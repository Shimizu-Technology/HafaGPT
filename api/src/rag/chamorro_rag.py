"""
Helper module for RAG (Retrieval-Augmented Generation) functionality.
Loads the Chamorro grammar vector database and provides search capabilities.
"""

import bisect
import os
import re
import unicodedata
import threading
import time
from collections.abc import Iterable
from contextlib import closing
from langchain_postgres import PGVector
from langchain_openai import OpenAIEmbeddings
from src.rag.retrieval_runtime import (
    CONNECT_TIMEOUT_SECONDS,
    EMBEDDING_TIMEOUT_SECONDS,
    RetrievalStopped,
    check_retrieval,
    database_connect_options,
)

from src.rag.source_policy import (
    assert_collection_use_allowed,
    annotate_metadata,
    get_registered_source,
    is_retrieval_allowed,
    retrieval_metadata_filter,
    retrieval_metadata_filter_for_roles,
    sources_explicitly_mentioned,
    source_weight,
)
from src.rag.source_reviews import build_citation_contract
from src.rag.query_classification import detect_query_type
from src.rag.translation_policy import (
    extract_short_lexical_target,
    extract_translation_retrieval_payload,
    is_passage_translation,
)
from src.rag.embedding_contract import (
    runtime_embedding_contract,
    validate_collection_contract,
)
from src.rag.collection_names import configured_collection_name


class ResponsiveOpenAIEmbeddings(OpenAIEmbeddings):
    """Check Stop between the embedding HTTP call and the vector SQL query."""

    def embed_query(self, text: str, **kwargs) -> list[float]:
        check_retrieval()
        result = super().embed_query(text, **kwargs)
        check_retrieval()
        return result


def normalize_chamorro_text(text: str) -> str:
    """
    Normalize Chamorro text for consistent matching across different character encodings.
    
    Handles common variations in user input:
    - Removes accents/diacritics (å → a, ñ → n, ó → o)
    - Normalizes glottal stops (', ', ʼ, ` → ')
    - Converts to lowercase for case-insensitive matching
    
    Examples:
        "Manana si Yu'os" → "manana si yu'os"
        "Håfa Adai" → "hafa adai"
        "siña" → "sina"
        "Yu'os" / "Yuos" / "Yu`os" → "yu'os"
    
    This allows users to type without worrying about special characters:
    - "manana si yuos" will match "Manana si Yu'os"
    - "hafa adai" will match "Håfa Adai"
    
    Args:
        text: The text to normalize
        
    Returns:
        Normalized text (lowercase, no accents, standardized glottal stops)
    """
    if not text:
        return text
    
    # Convert to lowercase first
    text = text.lower()
    
    # Normalize all glottal stop variations to a single apostrophe
    # Handles: ' (curly right), ' (curly left), ʼ (modifier letter), ` (backtick), ' (straight)
    text = re.sub(r"['ʼ`'']", "'", text)
    
    # Remove diacritics/accents while preserving base characters
    # NFD = decompose characters (å becomes a + combining ring)
    # Then filter out combining marks (category Mn)
    text = unicodedata.normalize('NFD', text)
    text = ''.join(char for char in text if unicodedata.category(char) != 'Mn')
    
    return text


def extract_target_word(query: str) -> str:
    """
    Extract the target word from a lookup query (English→Chamorro OR Chamorro→English).
    
    Handles Chamorro words with apostrophes inside them (e.g., gofli'e', ga'lågu).
    
    Examples:
        English→Chamorro:
        - "What is 'listen' in Chamorro?" → "listen"
        - "How do you say 'house'?" → "house"
        - "Translate 'apple' to Chamorro" → "apple"
        - "What is the Chamorro word for 'water'?" → "water"
        
        Chamorro→English:
        - "What does 'patgon' mean?" → "patgon"
        - "What does patgon mean in English?" → "patgon"
        - "Translate 'ga'lågu' to English" → "ga'lågu"
        - "What is 'bunitu' in English?" → "bunitu"
        - "What does 'gofli'e'' mean?" → "gofli'e'"
    
    Args:
        query: The user's question
        
    Returns:
        The extracted word, or empty string if not found
    """
    import re
    from src.rag.translation_policy import (
        classify_translation_request,
        extract_translation_payload,
        is_passage_translation,
        translation_direction,
    )

    if is_passage_translation(query):
        return ""
    
    # Pattern 1: Word between single quotes (as delimiters, not apostrophes in word)
    # Use non-greedy match (.*?) to get content between OUTER quotes
    # Key: Match quotes that are preceded by whitespace or start of string (not word chars)
    # This avoids matching apostrophes INSIDE words like gofli'e'
    match = re.search(r"(?:^|\s)'(.+?)'(?=\s|to|in|mean|\?|$)", query)
    if match:
        return match.group(1).strip().lower()
    
    # Pattern 2: Word between double quotes
    match = re.search(r'(?:^|\s)"(.+?)"(?=\s|to|in|mean|\?|$)', query)
    if match:
        return match.group(1).strip().lower()

    # Pattern 2b: Word between typographic quotes copied from phones or rich text
    match = re.search(r'(?:^|\s)[“”]([^“”]+)[“”](?=\s|to|in|mean|\?|$)', query)
    if match:
        return match.group(1).strip().lower()

    match = re.search(r"(?:^|\s)[‘’]([^‘’]+)[‘’](?=\s|to|in|mean|\?|$)", query)
    if match:
        return match.group(1).strip().lower()
    
    # Pattern 3: "what does X mean" (Chamorro→English, NO quotes)
    # Match word that can contain apostrophes
    match = re.search(r"what does ([^\s?,]+(?:'[^\s?,]+)*) mean", query, re.IGNORECASE)
    if match:
        return match.group(1).strip().lower()
    
    # Pattern 4: "what is X in English" (Chamorro→English, NO quotes)
    match = re.search(r"what is ([^\s?,]+(?:'[^\s?,]+)*) in english", query, re.IGNORECASE)
    if match:
        return match.group(1).strip().lower()
    
    # Pattern 5: "what is X in Chamorro" (English→Chamorro, NO quotes)
    match = re.search(
        r"what is\s+([^\s?,]+)\s+in\s+chamor(?:ro|u)",
        query,
        re.IGNORECASE,
    )
    if match:
        return match.group(1).strip().lower()
    
    # Pattern 6: "how do/would you say X", "I want to say X", "how would we
    # write X" (English→Chamorro, NO quotes), including phrases like "thank you"
    if translation_direction(query) == "to_chamorro" and not re.search(
        r"\b(?:word for|translate)\b", query, re.IGNORECASE
    ):
        target = extract_translation_payload(query)
        if target:
            return target.lower()
    
    # Pattern 7: "word for X" (English→Chamorro), including short phrases
    match = re.search(r"word for (.+?)[?.!]*$", query, re.IGNORECASE)
    if match:
        return match.group(1).strip().lower()
    
    # Pattern 8: "translate X to" (handles both directions)
    match = re.search(r"translate ([^\s?,]+(?:'[^\s?,]+)*) to", query, re.IGNORECASE)
    if match:
        return match.group(1).strip().lower()
    
    # Pattern 9: "the chamorro word for X" (English→Chamorro)
    match = re.search(r"chamorro word for (.+?)[?.!]*$", query, re.IGNORECASE)
    if match:
        return match.group(1).strip().lower()

    # Any other recognized single-word request, such as "What's the Chamorro for tree?"
    if classify_translation_request(query) == "single_word_lookup":
        return extract_translation_payload(query).strip(" \t.,!?;:").lower()

    return ""


def _chamorro_keyword_query_params(target_lower: str, collection_name: str, k: int) -> tuple:
    """Keep SQL placeholders aligned when collection scoping is changed."""
    return (
        f'**{target_lower}**\n%%',
        f'**{target_lower}** %%',
        f'%%\n{target_lower}%%',
        collection_name,
        f'**{target_lower}**\n%%',
        f'**{target_lower}** %%',
        f'%%\n{target_lower}%%',
        k * 2,
    )


def _english_keyword_query_params(target_lower: str, collection_name: str, k: int) -> tuple:
    """Keep ranking expressions, collection scope, and search filter in order."""
    escaped_target = re.escape(target_lower)
    return (
        rf'meaning\s*\|\s*([a-z]+\.\s*)?{escaped_target}\s*(?:[,;.]|\n|$)',
        rf'(^|[|\n])\s*{escaped_target}\s*\|',
        rf'meaning\s*\|\s*([a-z]+\.\s*)?{escaped_target}\s*\(',
        rf'[,;]\s*{escaped_target}\s*[,;.]',
        rf'\({escaped_target}\)',
        rf'meaning\s*\|\s*([a-z]+\.\s*)?{escaped_target}\s*-',
        rf'\n{escaped_target}\s+[a-z]',
        collection_name,
        rf'(^|[^a-z]){escaped_target}([^a-z]|$)',
        k * 3,
    )


def _extract_english_lookup_candidate(content: str, target_word: str) -> str | None:
    """Extract a Chamorro candidate from the dictionary chunk formats in use.

    The production collection contains legacy ``**headword**`` chunks,
    Chamoru.info ``entry | ...`` tables, and revised-dictionary rows shaped like
    ``| English | Chamorro |``. Keeping format recognition here prevents ad/footer
    text that merely mentions the English word from becoming translation evidence.
    """
    target_pattern = re.compile(
        rf"(^|[^a-z]){re.escape(target_word.casefold())}([^a-z]|$)",
        re.IGNORECASE,
    )

    entry_match = re.search(r"(?im)^\s*entry\s*\|\s*([^|\n]+)", content)
    meaning_match = re.search(r"(?im)^\s*meaning\s*\|\s*([^\n]+)", content)
    if entry_match and meaning_match and target_pattern.search(meaning_match.group(1).casefold()):
        return entry_match.group(1).strip()

    bold_headword = re.match(r"\s*\*\*([^*]+)\*\*", content)
    if bold_headword:
        definition_area = "\n".join(content.splitlines()[:4]).casefold()
        if target_pattern.search(definition_area):
            return bold_headword.group(1).strip()

    if re.search(r"\|\s*[-:]{3,}", content):
        table_mapping = re.search(
            rf"(?im)(?:^|\|)\s*{re.escape(target_word)}\s*\|\s*([^|\n]+)",
            content,
        )
        if table_mapping:
            return table_mapping.group(1).strip()

    return None


def _clip_english_lookup_evidence(content: str, target_word: str, max_chars: int = 3000) -> str:
    """Keep the matching dictionary row without injecting an entire PDF page."""
    if len(content) <= max_chars:
        return content

    target_pattern = re.compile(
        rf"(^|[^a-z]){re.escape(target_word)}([^a-z]|$)",
        re.IGNORECASE,
    )
    lines = content.splitlines()
    for index, line in enumerate(lines):
        if target_pattern.search(line):
            excerpt = "\n".join(lines[max(0, index - 2):index + 3]).strip()
            if excerpt:
                return excerpt[:max_chars]

    return content[:max_chars]


MAX_REFERENCE_CHARS = 4000
_WINDOW_STOP_WORDS = frozenset(
    "what when where which with would could should about does mean chamorro chamoru "
    "english translate this that these those there their from have word words".split()
)


def window_reference(content: str, query: str, max_chars: int = MAX_REFERENCE_CHARS) -> str:
    """Return the part of an oversized chunk around the request's terms.

    A few legacy chunks hold whole chapters (one grammar chunk is 337k
    characters). Prefix truncation then keeps only the chapter opening. This
    read-time window keeps the passage that mentions the request instead; the
    stored chunk is unchanged.
    """

    if len(content) <= max_chars:
        return content
    lowered = content.casefold()
    terms = {
        term
        for term in re.findall(r"[^\W\d_][\w'’]{3,}", (query or "").casefold())
        if term not in _WINDOW_STOP_WORDS
    }
    matches = sorted(
        (match.start(), term, not re.match(r"[^\W\d_]", lowered[match.end():match.end() + 1]))
        for term in terms
        for match in re.finditer(rf"(?<![^\W\d_]){re.escape(term)}", lowered)
    )
    if not matches:
        return content[:max_chars] + f"\n[Excerpt: first {max_chars} of {len(content)} characters]"
    positions = [(position, term) for position, term, _whole in matches]
    # A term that only starts a longer word ("trees" for "tree") anchors the
    # window only when no whole-word occurrence exists.
    anchors = [index for index, (_position, _term, whole) in enumerate(matches) if whole] or range(len(positions))
    span = max_chars * 2 // 3
    best_start, best_score = positions[anchors[0]][0], 0
    for index in anchors:
        position = positions[index][0]
        end = bisect.bisect_left(positions, (position + span,), index)
        window_terms = {term for _other, term in positions[index:end]}
        if len(window_terms) > best_score:
            best_start, best_score = position, len(window_terms)
    start = max(0, best_start - max_chars // 3)
    line_start = content.rfind("\n", 0, start)
    if line_start != -1 and start - line_start < 400:
        start = line_start + 1
    end = min(len(content), start + max_chars)
    return (
        f"[Excerpt: characters {start + 1}-{end} of {len(content)}, centered on the request's terms]\n"
        + content[start:end]
    )


def _is_low_quality_semantic_chunk(content: str, metadata: dict) -> bool:
    """Exclude book-navigation fragments that are poor evidence for an answer."""

    normalized = content.casefold()
    if "....." in content:
        return True
    if metadata.get("source_id") == "chung_grammar_2020":
        try:
            if int(metadata.get("page", 0)) >= 720:
                return True
        except (TypeError, ValueError):
            pass
    # Dense comma-and-page-number runs are index entries, not explanatory prose.
    page_number_tokens = re.findall(r"\b\d{1,3}(?:-\d{1,3})?\b", normalized)
    return len(page_number_tokens) >= 12 and content.count(",") >= 8


def _requires_grammar_evidence(query: str, query_type: str) -> bool:
    """Identify questions where a dictionary-only result set is structurally weak."""

    if query_type != "educational":
        return False
    grammar_concepts = re.compile(
        r"\b(?:grammar|possess(?:ion|ive|or|ed)?|focus marker|word order|"
        r"sentence structures?|conjugat(?:e|ion)|agreements?|pronouns?|verbs?|nouns?|"
        r"adjectives?|tenses?|aspects?|clauses?|subjects?|objects?)\b",
        re.IGNORECASE,
    )
    return bool(grammar_concepts.search(query))


class ChamorroRAG:
    def __init__(
        self,
        connection="postgresql://localhost/chamorro_rag",
        collection_name: str | None = None,
        intended_use: str = "production_rag",
    ):
        """Initialize the RAG system with the Chamorro grammar database."""
        print("📚 Loading Chamorro grammar knowledge base...")
        
        # Get database URL from environment
        import os
        connection = os.getenv("DATABASE_URL", connection)
        self.collection_name = collection_name or configured_collection_name()
        self.intended_use = intended_use
        assert_collection_use_allowed(self.collection_name, intended_use)
        
        # Store connection string for reconnection
        self.connection = connection
        
        # EMBEDDING CONFIGURATION
        # Choose between local (free, private, memory-heavy) or cloud (paid, fast, lightweight)
        embedding_mode = os.getenv("EMBEDDING_MODE", "openai").lower()
        self.embedding_contract = runtime_embedding_contract(embedding_mode)
        
        if embedding_mode == "local":
            # LOCAL EMBEDDINGS (HuggingFace)
            # Pros: Free, private, offline, multilingual
            # Cons: 500MB RAM, slow startup, needs 4GB+ server
            # Good for: High traffic (30k+ queries/month), privacy concerns, self-hosting
            print("🔧 Using LOCAL embeddings (HuggingFace)")
            from langchain_huggingface import HuggingFaceEmbeddings
            self.embeddings = HuggingFaceEmbeddings(
                model_name="paraphrase-multilingual-MiniLM-L12-v2",
                model_kwargs={'device': 'cpu'}
            )
        else:
            # CLOUD EMBEDDINGS (OpenAI) - DEFAULT
            # Pros: 10MB RAM, instant startup, better quality, scalable
            # Cons: ~$0.0001 per query, network latency, requires API key
            # Good for: Low-medium traffic, memory-constrained servers, Render free/starter
            print("☁️  Using CLOUD embeddings (OpenAI)")
            self.embeddings = ResponsiveOpenAIEmbeddings(
                model="text-embedding-3-small",
                openai_api_key=os.getenv("OPENAI_API_KEY"),
                dimensions=384,  # Match the governed collection contract.
                request_timeout=EMBEDDING_TIMEOUT_SECONDS,
                max_retries=0,
            )
        
        # Initialize vector store connection
        self._init_vectorstore()
        
        print("✅ Knowledge base loaded!")
    
    def _init_vectorstore(self):
        """Initialize or reinitialize the vector store connection."""
        # Create a fresh connection for the vector store
        # This helps with serverless databases (like Neon) that close idle connections
        self.vectorstore = PGVector(
            embeddings=self.embeddings,
            collection_name=self.collection_name,
            connection=self.connection,
            use_jsonb=True,
            embedding_length=384,  # Explicit embedding dimensions for PGVector
            # Add connection pool settings for better reliability
            pre_delete_collection=False,  # Don't delete collection on init.
            engine_args={
                "connect_args": database_connect_options(),
                "pool_timeout": CONNECT_TIMEOUT_SECONDS,
                "pool_pre_ping": True,
            },
        )
        self._assert_embedding_contract()

    def _assert_embedding_contract(self) -> None:
        """Fail closed before querying a governed collection in the wrong space."""
        with self._get_db_connection_with_retry() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT cmetadata FROM langchain_pg_collection WHERE name = %s",
                    (self.collection_name,),
                )
                row = cursor.fetchone()
        metadata = row[0] if row else None
        validate_collection_contract(
            self.collection_name,
            metadata,
            self.embedding_contract,
        )
    
    def _retry_on_connection_error(self, func, *args, **kwargs):
        """
        Retry a function if it fails due to database connection errors.
        Common with Neon/serverless PostgreSQL that close idle connections.
        """
        max_retries = 2  # Reduced from 3 - faster failure if real issue
        retry_delay = 0.5  # Reduced from 1 - faster retry
        
        for attempt in range(max_retries):
            check_retrieval()
            try:
                return func(*args, **kwargs)
            except RetrievalStopped:
                raise
            except Exception as e:
                check_retrieval()
                error_msg = str(e)
                # Check if it's a connection error
                if any(keyword in error_msg.lower() for keyword in ['ssl', 'connection', 'closed', 'timeout']):
                    if attempt < max_retries - 1:
                        # Only log on first retry to reduce noise
                        if attempt == 0:
                            print(f"⚠️  Database connection issue, reconnecting...")
                        time.sleep(retry_delay * (attempt + 1))  # Exponential backoff: 0.5s, 1s
                        # SQLAlchemy invalidates disconnected connections. Keep
                        # the shared store/engine instead of leaking a new pool
                        # on every request retry.
                        continue
                # If not a connection error or max retries reached, raise
                raise
    
    def _get_db_connection_with_retry(self, max_retries=2):
        """
        Get a database connection with retry logic for SSL/connection errors.
        
        Neon (serverless PostgreSQL) closes idle connections, which can cause
        SSL connection errors. This method retries connection on failure.
        
        Returns:
            A psycopg connection object
        """
        import psycopg
        import os
        
        last_error = None
        for attempt in range(max_retries):
            check_retrieval()
            try:
                conn = psycopg.connect(os.getenv("DATABASE_URL"), **database_connect_options())
                return conn
            except Exception as e:
                last_error = e
                error_msg = str(e).lower()
                # Check if it's a connection error worth retrying
                if any(keyword in error_msg for keyword in ['ssl', 'connection', 'closed', 'timeout', 'refused']):
                    if attempt < max_retries - 1:
                        if attempt == 0:
                            print(f"⚠️  Database connection failed, retrying...")
                        time.sleep(0.5 * (attempt + 1))  # Exponential backoff
                        continue
                # Not a retryable error, raise immediately
                raise
        
        # All retries exhausted
        raise last_error
    
    def _keyword_search_dictionaries(self, target_word, k=3):
        """
        Fast keyword search for dictionary entries.
        
        IMPORTANT: Our dictionaries have CHAMORRO headwords, not English headwords.
        Format: **hånom** noun. water; liquid.
        
        This method uses SQL for CHAMORRO→ENGLISH lookups (exact headword match).
        For ENGLISH→CHAMORRO, we rely on semantic search (see _search_impl).
        
        Args:
            target_word: The Chamorro word to look up (e.g., "mamahlao", "gofli'e'", "patgon")
            k: Number of results to return
            
        Returns:
            List of documents from dictionaries containing the Chamorro word
        """
        if not target_word:
            return []
        
        try:
            import os
            from langchain_core.documents import Document
            
            target_lower = target_word.lower()
            
            # SQL search for Chamorro headwords (fast and accurate)
            try:
                with closing(self._get_db_connection_with_retry()) as conn, closing(conn.cursor()) as cur:

                    # Search for Chamorro headword entries
                    # Priority: exact headword match > word in definition > word anywhere
                    cur.execute("""
                        SELECT
                            embedding.document,
                            embedding.cmetadata,
                            CASE
                                -- Priority 1: Exact headword match (at start of entry)
                                WHEN embedding.document ILIKE %s OR embedding.document ILIKE %s THEN 1
                                -- Priority 2: Word in first few lines (definition area)
                                WHEN embedding.document ILIKE %s THEN 2
                                ELSE 3
                            END as priority
                        FROM langchain_pg_embedding AS embedding
                        JOIN langchain_pg_collection AS collection
                          ON collection.uuid = embedding.collection_id
                        WHERE collection.name = %s
                        AND (embedding.cmetadata->>'source' ILIKE '%%dictionary%%'
                             OR embedding.cmetadata->>'source' ILIKE '%%TOD%%')
                        AND embedding.cmetadata->>'source' NOT ILIKE '%%supplemental%%'
                        AND (
                            embedding.document ILIKE %s
                            OR embedding.document ILIKE %s
                            OR embedding.document ILIKE %s
                        )
                        ORDER BY priority ASC, LENGTH(embedding.document) ASC
                        LIMIT %s
                    """, _chamorro_keyword_query_params(target_lower, self.collection_name, k))

                    results = cur.fetchall()
                    check_retrieval()
                
                if results:
                    docs = []
                    seen_content = set()  # Deduplicate
                    
                    for content, metadata, priority in results:
                        # Skip duplicates
                        if content in seen_content:
                            continue
                        
                        # Extract the first 3-4 lines (headword and definition, before examples)
                        lines = content.split('\n')
                        first_lines = '\n'.join(lines[:4]).lower()
                        
                        # Word must appear in first few lines (headword/definition area, not examples)
                        if target_lower in first_lines:
                            seen_content.add(content)
                            if not is_retrieval_allowed(metadata, "lookup"):
                                continue
                            docs.append(Document(
                                page_content=content,
                                metadata=annotate_metadata(metadata),
                            ))
                            
                            if len(docs) >= k:
                                break
                    
                    if docs:
                        return docs
                        
            except RetrievalStopped:
                raise
            except Exception as e:
                error_msg = str(e).lower()
                # Let connection errors bubble up for retry (don't try semantic search which will also fail)
                if any(keyword in error_msg for keyword in ['ssl', 'connection', 'closed', 'timeout', 'reset', 'refused']):
                    print(f"⚠️  SQL search connection error (will retry): {type(e).__name__}")
                    raise  # Let retry wrapper handle this
                print(f"⚠️  SQL search error: {type(e).__name__}")
                # Fall through to semantic search
            
            # Fall back to semantic search + filtering if SQL failed
            check_retrieval()
            results = self.vectorstore.similarity_search(
                target_word,
                k=k*5,
                filter=None
            )
            
            # Filter to only dictionary sources containing the target word
            dict_results = []
            
            for doc in results:
                source = doc.metadata.get('source', '').lower()
                content = doc.page_content.lower()
                
                # Must be from a dictionary
                if not any(dict_name in source for dict_name in ['dictionary', 'tod', 'chamoru_info']):
                    continue

                if not is_retrieval_allowed(doc.metadata, "lookup"):
                    continue
                
                # Must contain the target word
                if target_lower in content:
                    doc.metadata = annotate_metadata(doc.metadata)
                    dict_results.append(doc)
                    if len(dict_results) >= k:
                        break
            
            return dict_results
            
        except RetrievalStopped:
            raise
        except Exception as e:
            error_msg = str(e).lower()
            # Let connection errors bubble up for retry
            if any(keyword in error_msg for keyword in ['ssl', 'connection', 'closed', 'timeout', 'reset', 'refused']):
                print(f"⚠️  Keyword search connection error (will retry): {type(e).__name__}")
                raise  # Let retry wrapper handle this
            print(f"⚠️  Keyword search error: {type(e).__name__}")
            return []
    
    def dictionary_homograph_senses(self, headwords: Iterable[str]) -> dict[str, tuple[tuple[str, dict], ...]]:
        """Return extra governed senses for exact headwords, keyed by headword.

        The bundled dictionary JSON is keyed by headword, so a second entry
        with the same spelling (Chamoru.info records ``un`` both as the
        agreement marker and as "A, an, one (indefinite article)") is lost.
        The governed collection keeps each entry. The index holds only the
        headword and its meaning line, loaded once with a read-only query.
        """
        index = self._homograph_index()
        return {headword: index.get(headword, ()) for headword in headwords}

    # One scan per process: concurrent cold callers wait for the first, and a
    # failed scan is not retried until the backoff passes.
    _homograph_lock = threading.Lock()
    HOMOGRAPH_RETRY_SECONDS = 60.0

    def _homograph_index(self) -> dict[str, tuple[tuple[str, dict], ...]]:
        cached = getattr(self, "_homograph_cache", None)
        if cached is not None:
            return cached
        with self._homograph_lock:
            cached = getattr(self, "_homograph_cache", None)
            if cached is not None:
                return cached
            failed_at = getattr(self, "_homograph_failed_at", None)
            if failed_at is not None and time.monotonic() - failed_at < self.HOMOGRAPH_RETRY_SECONDS:
                return {}
            try:
                self._homograph_cache = self._load_homograph_index()
            except Exception as error:
                self._homograph_failed_at = time.monotonic()
                print(f"⚠️  Dictionary homograph senses unavailable; retrying after "
                      f"{self.HOMOGRAPH_RETRY_SECONDS:.0f}s: {type(error).__name__}")
                return {}
            return self._homograph_cache

    def _load_homograph_index(self) -> dict[str, tuple[tuple[str, dict], ...]]:
        # Chamoru.info entry documents begin "entry | <headword>" and carry a
        # "meaning | ..." row. Plain string functions keep this one scan fast;
        # grouping happens here rather than in a slower SQL aggregate.
        with closing(self._get_db_connection_with_retry()) as conn, closing(conn.cursor()) as cur:
            cur.execute(
                r"""
                SELECT
                    lower(trim(split_part(split_part(embedding.document, E'\n', 1), '|', 2))),
                    trim(split_part(split_part(
                        substring(embedding.document from strpos(embedding.document, E'\nmeaning |') + 1),
                        E'\n', 1), '|', 2)),
                    embedding.cmetadata
                FROM langchain_pg_embedding AS embedding
                JOIN langchain_pg_collection AS collection
                  ON collection.uuid = embedding.collection_id
                WHERE collection.name = %s
                  AND embedding.document LIKE 'entry |%%'
                  AND strpos(embedding.document, E'\nmeaning |') > 0
                """,
                (self.collection_name,),
            )
            rows = cur.fetchall()
        entries: dict[str, dict[object, tuple[str, dict]]] = {}
        for headword, meaning, metadata in rows:
            metadata = metadata or {}
            if not headword or not meaning or metadata.get("source_id") != "chamoru_info_dictionary":
                continue
            key = " ".join(re.sub(r"[^\w'-]+", " ", unicodedata.normalize("NFC", headword.replace("’", "'"))).split())
            entries.setdefault(key, {}).setdefault(metadata.get("entry_id") or metadata.get("source"), (meaning, metadata))
        index: dict[str, list[tuple[str, dict]]] = {}
        for key, by_entry in entries.items():
            if len(by_entry) < 2:
                continue
            for meaning, metadata in by_entry.values():
                if is_retrieval_allowed(metadata, "lookup"):
                    index.setdefault(key, []).append((meaning, annotate_metadata(metadata)))
        return {key: tuple(values) for key, values in index.items()}

    def _english_to_chamorro_search(self, english_word, k=3):
        """
        Search for Chamorro translations of an English word.
        
        FIXES THE SEMANTIC SEARCH GAP:
        Semantic search fails for simple word lookups like "What is 'red' in Chamorro?"
        because embeddings of "red" don't match "agaga': red (color)".
        
        This method uses SQL to search dictionary DEFINITIONS for the English word,
        then returns the Chamorro headword + definition.
        
        Args:
            english_word: The English word to find Chamorro translation for (e.g., "red", "tomorrow", "want")
            k: Number of results to return
            
        Returns:
            List of documents with Chamorro translations
        """
        if not english_word or len(english_word) < 2:
            return []
        
        try:
            import os
            from langchain_core.documents import Document
            
            target_lower = english_word.lower().strip()
            
            # SQL search for English words in dictionary definitions
            try:
                with closing(self._get_db_connection_with_retry()) as conn, closing(conn.cursor()) as cur:

                    # Search for English words in definitions
                    # KEY FIX: Prioritize DIRECT translations over compound phrases
                    # Direct translation: "hand, arm" (word + comma/semicolon/dash)
                    # Compound phrase: "hand over" (word + space + another word)
                    cur.execute("""
                        SELECT
                            embedding.document,
                            embedding.cmetadata,
                            CASE
                                -- Priority 1: exact primary meaning on its own line.
                                -- This keeps "tree." ahead of qualified senses such
                                -- as "tree--bent" for a generic tree lookup.
                                WHEN embedding.document ~* %s THEN 1
                                -- Current revised-dictionary tables use | English | Chamorro | rows.
                                WHEN embedding.cmetadata->>'source' ILIKE '%%Revised-Chamorro-Dictionary%%'
                                     AND embedding.document ~* %s THEN 1
                                -- Priority 2: a qualified primary noun, e.g. "banana (ripe)".
                                WHEN embedding.document ~* %s THEN 2
                                -- Priority 3: Word as a complete alternative meaning (after comma/semicolon)
                                -- e.g., ", angry" or "; mad"
                                WHEN embedding.document ~* %s THEN 3
                                -- Priority 4: Word in parenthetical - e.g., "(hand)" or "(fish)"
                                WHEN embedding.document ~* %s THEN 4
                                -- Priority 5: qualified primary meaning, e.g. "tree--bent".
                                WHEN embedding.document ~* %s THEN 5
                                -- Priority 6 (LOWER): COMPOUND PHRASE - word followed by space + another word
                                -- e.g., "hand over" or "fish by poisoning" - these are VERBS not NOUNS
                                WHEN embedding.document ~* %s THEN 6
                                -- Priority 7: Word appears anywhere else
                                ELSE 7
                            END as priority
                        FROM langchain_pg_embedding AS embedding
                        JOIN langchain_pg_collection AS collection
                          ON collection.uuid = embedding.collection_id
                        WHERE collection.name = %s
                        AND (embedding.cmetadata->>'source' ILIKE '%%dictionary%%'
                             OR embedding.cmetadata->>'source' ILIKE '%%TOD%%'
                             OR embedding.cmetadata->>'source' ILIKE '%%chamoru_info%%')
                        AND embedding.cmetadata->>'source' NOT ILIKE '%%supplemental%%'
                        AND embedding.document ~* %s
                        ORDER BY priority ASC, LENGTH(embedding.document) ASC
                        LIMIT %s
                    """, _english_keyword_query_params(target_lower, self.collection_name, k))

                    results = cur.fetchall()
                    check_retrieval()
                
                if results:
                    docs = []
                    seen_words = set()  # Deduplicate by Chamorro headword/translation
                    
                    for content, metadata, priority in results:
                        chamorro_candidate = _extract_english_lookup_candidate(content, target_lower)
                        if not chamorro_candidate:
                            continue

                        candidate_key = normalize_chamorro_text(chamorro_candidate)
                        if candidate_key in seen_words:
                            continue

                        if not is_retrieval_allowed(metadata, "lookup"):
                            continue

                        seen_words.add(candidate_key)
                        docs.append(Document(
                            page_content=_clip_english_lookup_evidence(content, target_lower),
                            metadata=annotate_metadata(metadata),
                        ))

                        if len(docs) >= k:
                            break
                    
                    if docs:
                        return docs
                        
            except RetrievalStopped:
                raise
            except Exception as e:
                error_msg = str(e).lower()
                # Let connection errors bubble up for retry
                if any(keyword in error_msg for keyword in ['ssl', 'connection', 'closed', 'timeout', 'reset', 'refused']):
                    print(f"⚠️  English→Chamorro SQL connection error (will retry): {type(e).__name__}")
                    raise  # Let retry wrapper handle this
                print(f"⚠️  English→Chamorro SQL search error: {type(e).__name__}")
                # Fall through to return empty
            
            return []
            
        except RetrievalStopped:
            raise
        except Exception as e:
            error_msg = str(e).lower()
            # Let connection errors bubble up for retry
            if any(keyword in error_msg for keyword in ['ssl', 'connection', 'closed', 'timeout', 'reset', 'refused']):
                print(f"⚠️  English→Chamorro connection error (will retry): {type(e).__name__}")
                raise  # Let retry wrapper handle this
            print(f"⚠️  English→Chamorro search error: {type(e).__name__}")
            return []
    
    def search(self, query, k=3, card_type=None):
        """
        Search for relevant information in the Chamorro grammar book.
        Uses a two-stage approach:
        1. Keyword-based retrieval for known phrases/greetings (with normalization)
        2. Semantic search with source boosting
        
        Args:
            query: The user's question
            k: Number of relevant chunks to retrieve (default 3)
            card_type: Optional card type for source prioritization ('words', 'phrases', 'numbers', 'cultural')
            
        Returns:
            List of tuples (content, metadata) for relevant chunks
        """
        return self._retry_on_connection_error(self._search_impl, query, k, card_type)
    
    def _search_impl(self, query, k=3, card_type=None):
        """Implementation of search with retry wrapper."""
        check_retrieval()
        query_lower = query.lower()
        
        # PHASE 1 FIX: Clean query before embedding search
        # Remove contaminating words that cause semantic search to match wrong results
        passage_translation = is_passage_translation(query)
        translation_payload = extract_translation_retrieval_payload(query)
        if passage_translation and translation_payload:
            # Embed the content the user wants translated, not wrapper text such
            # as "what does this mean" or the surrounding school-chat context.
            clean_query = translation_payload.casefold()
        else:
            clean_query = query_lower
            contaminating_words = ['chamorro', 'chamoru', 'in chamorro', 'to chamorro']
            for word in contaminating_words:
                clean_query = clean_query.replace(word, '').strip()
        
        # Stage 0: PHASE 3 - Try keyword search for word translations first!
        query_type = detect_query_type(query)
        if card_type == 'words':
            query_type = 'lookup'
        elif card_type in ['phrases', 'common-phrases', 'numbers']:
            query_type = 'educational'
        elif card_type == 'cultural':
            query_type = 'cultural'

        # Do not attach governed citations to an ambiguous multi-block passage.
        # The chatbot still receives the complete original message and follows the
        # no-reference best-effort translation policy.
        if passage_translation and not translation_payload:
            return []
        
        short_lexical_target = extract_short_lexical_target(query)
        if query_type == 'lookup' or short_lexical_target:
            # Try to extract the target word
            target_word = short_lexical_target or extract_target_word(query)
            
            if target_word:
                # IMPORTANT: Only use SQL keyword search for CHAMORRO→ENGLISH lookups
                # Our dictionaries have Chamorro headwords, not English headwords
                # Detect if target word is likely Chamorro (has special chars or common patterns)
                is_chamorro_word = any(c in target_word for c in ["'", "å", "ñ", "ó", "é", "í", "ú", "ü"])
                
                # Also check if query explicitly asks for English translation
                is_cham_to_eng = any(phrase in query_lower for phrase in [
                    'in english',          # "What is X in English?"
                    'to english',          # "Translate X to English"
                    'mean in english',     # "What does X mean in English?"
                    'mean?',               # "What does X mean?"
                    'does ',               # "What does X..."
                    'translate to english' # Explicit translation request
                ])
                
                if is_chamorro_word or is_cham_to_eng:
                    # Chamorro→English: Use fast SQL keyword search for exact headword match
                    keyword_dict_results = self._keyword_search_dictionaries(target_word, k=k)
                    
                    if keyword_dict_results:
                        # Found dictionary entries! Return them directly
                        return [(doc.page_content, doc.metadata) for doc in keyword_dict_results]
                else:
                    # English→Chamorro: Search dictionary DEFINITIONS for the English word
                    eng_to_cham_results = self._english_to_chamorro_search(target_word, k=k)
                    
                    if eng_to_cham_results:
                        # Found Chamorro translations! Return them directly
                        return [(doc.page_content, doc.metadata) for doc in eng_to_cham_results]
        
        # A named source gets its own candidate lane. This prevents a small source
        # family from disappearing behind a larger eligible source family while
        # still enforcing the registry's query-role restrictions.
        search_query = clean_query if clean_query else query
        targeted_results = []
        for source_entry in sources_explicitly_mentioned(query, query_type):
            for source_pattern in source_entry["match"].get("source_contains", []):
                check_retrieval()
                targeted_results.extend(
                    self.vectorstore.similarity_search_with_score(
                        search_query,
                        k=max(k * 2, 10),
                        filter={"source": {"$ilike": f"%{source_pattern}%"}},
                    )
                )

        grammar_results = []
        if _requires_grammar_evidence(query, query_type):
            check_retrieval()
            grammar_results = self.vectorstore.similarity_search_with_score(
                search_query,
                k=max(k * 2, 10),
                filter=retrieval_metadata_filter_for_roles(
                    query_type,
                    {"reviewed_grammar"},
                ),
            )

        # Enforce source eligibility in PostgreSQL before nearest-neighbor ranking.
        # The previous search-all-then-filter flow allowed blocked collections to
        # consume the complete candidate window, producing an empty governed
        # context even when eligible evidence existed deeper in the collection.
        check_retrieval()
        eligible_results = self.vectorstore.similarity_search_with_score(
            search_query,
            k=max(k * 8, 20),
            filter=retrieval_metadata_filter(query_type),
        )
        results = targeted_results + grammar_results + eligible_results
        check_retrieval()
        
        # The source registry replaces the old global era-priority boosts. A
        # newspaper, tourism page, or cultural source can no longer outrank a
        # dictionary merely because it was assigned a larger integer.
        scored_results = []
        seen_content: set[str] = set()
        max_vector_distance = (
            float(os.getenv("RAG_MAX_VECTOR_DISTANCE", "0.75"))
            if hasattr(self, "embedding_contract")
            else float("inf")
        )
        for doc, distance in results:
            if float(distance) > max_vector_distance:
                continue
            if doc.page_content in seen_content:
                continue
            if not is_retrieval_allowed(doc.metadata, query_type):
                continue

            seen_content.add(doc.page_content)
            doc.metadata = annotate_metadata(doc.metadata)
            if _is_low_quality_semantic_chunk(doc.page_content, doc.metadata):
                continue
            # PGVector returns a distance, where smaller means more relevant.
            # Convert it into a bounded relevance value before applying the
            # registry's intentionally modest source-authority weight.
            relevance = 1.0 / (1.0 + max(float(distance), 0.0))
            score = relevance * source_weight(doc.metadata, query_type)
            scored_results.append((doc, score))
        
        # Sort by score and take top k
        scored_results.sort(key=lambda x: x[1], reverse=True)
        top_results = scored_results[:k]
        if (
            top_results
            and _requires_grammar_evidence(query, query_type)
            and not any(
                doc.metadata.get("content_role") == "reviewed_grammar"
                for doc, _score in top_results
            )
        ):
            grammar_result = next(
                (
                    result
                    for result in scored_results
                    if result[0].metadata.get("content_role") == "reviewed_grammar"
                ),
                None,
            )
            if grammar_result:
                top_results[-1] = grammar_result
        
        return [(doc.page_content, doc.metadata) for doc, score in top_results]
    
    def create_context(self, query, k=3, card_type=None):
        """
        Create a context string for the LLM from retrieved documents.
        
        Args:
            query: The user's question
            k: Number of chunks to retrieve
            card_type: Optional card type for flashcard generation ('words', 'phrases', 'numbers', 'cultural')
            
        Returns:
            Tuple of (formatted_context, source_info_list) for the LLM prompt.
            Each source entry is a public, structured citation contract.
        """
        chunks = self.search(query, k=k, card_type=card_type)
        
        if not chunks:
            return "", []
        
        source_info: list[dict] = []
        seen_citations: set[tuple[str, object]] = set()
        
        passage_translation = is_passage_translation(query)
        context = "=== GOVERNED CHAMORRO REFERENCE MATERIAL ===\n"
        context += "Use each reference only for its stated evidence role.\n"
        if passage_translation:
            context += "Use these references to corroborate the passage analysis; they need not contain every surface form before you provide a complete translation.\n"
        else:
            context += "If the references are incomplete, answer what they support and say briefly what they do not cover.\n"
        context += "Do not let authentic usage, tourism copy, cultural context, or historical material decide canonical spelling or a single-word translation.\n"
        context += "Preserve Guam/CNMI or author-specific differences and explain them when relevant.\n"
        context += "An entry shows the senses its source records, not every use of the word; never call a form wrong or unusable only because its entry gives a different sense.\n\n"
        
        window_query = extract_translation_retrieval_payload(query) or query
        for i, (content, metadata) in enumerate(chunks, 1):
            content = window_reference(content, window_query)
            # Extract source information
            source_file = str(metadata.get('source', 'Unknown source'))
            page = metadata.get('page', 0)
            content_role = metadata.get('content_role', 'unregistered')
            source_region = metadata.get('source_region', 'unspecified')

            source_record = get_registered_source(str(metadata.get('source_id', '')))
            source_name = (
                source_record.get('name')
                if source_record
                else source_file.split('/')[-1].replace('.pdf', '')
            )
            if source_file.startswith(('http://', 'https://')):
                page = None

            citation = build_citation_contract(metadata) or {
                "source_id": str(metadata.get("source_id") or "unregistered"),
                "name": source_name,
                "url": None,
                "page": page,
                "content_role": content_role,
                "region": source_region,
            }
            citation.update(
                {
                    "page": page,
                    "locator": f"Page {page}" if page and page > 0 else None,
                    "evidence_kind": "legacy_retrieval",
                }
            )
            
            # Add to context with source info
            if page and page > 0:
                context += f"[Reference {i}: {source_name}, role={content_role}, region={source_region}, Page {page}]:\n{content}\n\n"
            else:
                context += f"[Reference {i}: {source_name}, role={content_role}, region={source_region}]:\n{content}\n\n"
            citation_key = (citation["source_id"], citation.get("page"))
            if citation_key not in seen_citations:
                seen_citations.add(citation_key)
                source_info.append(citation)
        
        context += "\n" + "="*60 + "\n"
        context += "CRITICAL INSTRUCTION:\n"
        context += "Base supported claims on the eligible references above.\n"
        context += "Cite factual claims inline using the exact source name in square brackets, for example [Chamoru.info dictionary].\n"
        context += "When a reference includes Citation locators, cite an underlying locator rather than only the container or index name.\n"
        if passage_translation:
            context += "For this passage translation, identify any unsupported uncertainty precisely; do not refuse the complete translation merely because a reference covers only part of it.\n"
        context += "If sources disagree, lead with the HåfaGPT vocabulary list form when one is supplied and name the other form with its source; otherwise state the disagreement briefly.\n"
        context += "="*60
        
        return context, source_info

# Create a single instance to be imported by the chatbot
try:
    rag = ChamorroRAG()
    RAG_ENABLED = True
except Exception as e:
    print(f"⚠️  Could not load RAG system: {type(e).__name__}")
    print("   Chatbot will work without grammar book context.")
    rag = None
    RAG_ENABLED = False
