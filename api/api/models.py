"""
Pydantic models for Chamorro Chatbot API

Request and response models for the FastAPI endpoints.
"""

from pydantic import BaseModel, ConfigDict, Field, StrictBool
from typing import Literal, Optional
from datetime import datetime
from uuid import UUID


class ChatRequest(BaseModel):
    """Request model for chat endpoint"""
    message: str = Field(..., description="The user's message", min_length=1)
    mode: str = Field(
        default="english",
        description="Chat mode: 'english', 'chamorro', or 'learn'"
    )
    intent: Optional[Literal["translate", "explain", "practice", "ask"]] = None
    learning_topic_id: Optional[str] = Field(default=None, max_length=160)
    session_id: Optional[str] = Field(
        default=None,
        description="Optional session ID for conversation continuity"
    )
    user_id: Optional[str] = Field(
        default=None,
        description="Optional user ID from Clerk authentication"
    )
    conversation_id: Optional[str] = Field(
        default=None,
        description="Optional conversation ID to attach message to"
    )

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "message": "How do I say good morning?",
                    "mode": "english",
                    "user_id": "user_2abc123def"
                },
                {
                    "message": "Håfa adai?",
                    "mode": "chamorro"
                }
            ]
        }
    }


class SourceInfo(BaseModel):
    """Information about a source used in the response"""
    name: str = Field(..., description="Name of the source")
    page: Optional[int] = Field(None, description="Page number if applicable")
    source_id: Optional[str] = Field(None, description="Stable governed source identifier")
    url: Optional[str] = Field(None, description="Public source URL when available")
    locator: Optional[str] = Field(None, description="Page, entry, or publication locator")
    content_role: Optional[str] = Field(None, description="Reviewed evidence role")
    region: Optional[str] = Field(None, description="Regional scope of the source")
    orthography: Optional[str] = Field(None, description="Orthography represented by the source")
    temporal_scope: Optional[str] = Field(None, description="Modern, living, historical, or mixed scope")
    usage_mode: Optional[str] = Field(None, description="Governed usage mode")
    authority_score: Optional[int] = Field(None, description="Reviewed authority score from 0 to 5")
    citation_required: Optional[bool] = Field(None, description="Whether claims require citation")
    accessed_at: Optional[str] = Field(None, description="Date the cited public source was accessed")
    support: Optional[str] = Field(None, description="How the citation supports the knowledge card")
    knowledge_card_id: Optional[str] = Field(None, description="Knowledge card identifier when applicable")
    evidence_kind: Optional[str] = Field(None, description="Runtime evidence path")


class ChatResponse(BaseModel):
    """Response model for chat endpoint"""
    saved: Optional[bool] = Field(default=None, description="Whether this exchange committed to saved history")
    save_warning: Optional[str] = Field(default=None, description="User-facing warning when history could not be saved")
    response: str = Field(..., description="The chatbot's response")
    mode: str = Field(..., description="Current chat mode")
    sources: list[SourceInfo] = Field(
        default=[],
        description="Sources used to generate the response"
    )
    used_rag: bool = Field(
        default=False,
        description="Whether RAG context was used"
    )
    used_web_search: bool = Field(
        default=False,
        description="Whether usable web search results informed the response"
    )
    response_time: Optional[float] = Field(
        None,
        description="Response time in seconds"
    )


class HealthResponse(BaseModel):
    """Health check response"""
    status: str = Field(..., description="Service status")
    database: str = Field(..., description="Database status, or not_checked for liveness probes")
    chunks: Optional[int] = Field(None, description="Total chunks in database")


class ErrorResponse(BaseModel):
    """Error response model"""
    error: str = Field(..., description="Error message")
    detail: Optional[str] = Field(None, description="Detailed error information")


# --- Conversation Models ---

class ConversationCreate(BaseModel):
    """Request to create a new conversation"""
    title: Optional[str] = Field(default="New Chat", description="Conversation title")
    learning_topic_id: Optional[str] = Field(
        default=None,
        max_length=64,
        description="Stable learning topic that started this conversation",
    )


class ConversationResponse(BaseModel):
    """Response model for a conversation"""
    id: str = Field(..., description="Unique conversation ID")
    user_id: Optional[str] = Field(None, description="Owner user ID")
    title: str = Field(..., description="Conversation title")
    created_at: datetime = Field(..., description="Creation timestamp")
    updated_at: datetime = Field(..., description="Last update timestamp")
    message_count: int = Field(default=0, description="Number of messages in conversation")
    learning_topic_id: Optional[str] = Field(
        default=None,
        description="Stable learning topic associated with this conversation",
    )


class ConversationListResponse(BaseModel):
    """Response model for listing conversations"""
    conversations: list[ConversationResponse] = Field(default=[], description="List of conversations")


class FileInfo(BaseModel):
    """Information about an uploaded file"""
    url: str = Field(..., description="S3 URL of the file")
    filename: str = Field(..., description="Original filename")
    type: str = Field(..., description="File type: 'image' or 'document'")
    content_type: Optional[str] = Field(default=None, description="MIME type")


class MessageResponse(BaseModel):
    """Response model for a single message"""
    id: int = Field(..., description="Message ID")
    role: str = Field(..., description="Message role: 'user', 'assistant', or 'system'")
    pending_id: Optional[str] = Field(default=None, description="Client request identifier for reconciling this saved exchange")
    edit_protocol: Optional[Literal["atomic-v1"]] = Field(default=None, description="Supported owner edit protocol")
    edit_revision: Optional[str] = Field(default=None, description="Opaque transcript revision required for atomic edits")
    content: str = Field(..., description="Message content")
    timestamp: datetime = Field(..., description="Message timestamp")
    sources: list[SourceInfo] = Field(default=[], description="Sources used (for assistant messages)")
    used_rag: bool = Field(default=False, description="Whether RAG was used")
    used_web_search: bool = Field(default=False, description="Whether web search was used")
    image_url: Optional[str] = Field(default=None, description="S3 URL of uploaded image (legacy, for backwards compatibility)")
    file_urls: Optional[list[FileInfo]] = Field(default=None, description="List of uploaded files (for user messages)")
    mode: Optional[str] = Field(default=None, description="Mode for system messages (english/chamorro/learn)")
    response_time: Optional[float] = Field(default=None, description="Response time in seconds (for assistant messages)")


class MessagesResponse(BaseModel):
    """Response model for conversation messages"""
    conversation_id: str = Field(..., description="Conversation ID")
    messages: list[MessageResponse] = Field(default=[], description="List of messages")


class SystemMessageCreate(BaseModel):
    """Request to create a system message (e.g., mode change)"""
    conversation_id: str = Field(..., description="Conversation ID")
    content: str = Field(..., description="System message content")
    mode: Optional[str] = Field(None, description="Mode for mode change messages")


class InitResponse(BaseModel):
    """Response model for /api/init - returns all initial data in one request"""
    conversations: list[ConversationResponse] = Field(default=[], description="List of user's conversations")
    messages: list[MessageResponse] = Field(default=[], description="Messages for active conversation")
    active_conversation_id: Optional[str] = Field(None, description="ID of the active conversation")


# --- Flashcard Models ---

class FlashcardResponse(BaseModel):
    """Response model for a single flashcard"""
    front: str = Field(..., description="Front of card (Chamorro word/phrase)")
    back: str = Field(..., description="Back of card (English translation)")
    pronunciation: Optional[str] = Field(None, description="Phonetic pronunciation guide")
    example: Optional[str] = Field(None, description="Example sentence in Chamorro")
    category: str = Field(..., description="Category/topic of the card")


class GenerateFlashcardsResponse(BaseModel):
    """Response model for flashcard generation"""
    flashcards: list[FlashcardResponse] = Field(..., description="Generated flashcards")
    topic: str = Field(..., description="Topic of the flashcards")
    count: int = Field(..., description="Number of cards generated")


# --- Flashcard Progress Models ---

class FlashcardCard(BaseModel):
    """A single flashcard for saving"""
    front: str
    back: str
    pronunciation: Optional[str] = None
    example: Optional[str] = None


class SaveDeckRequest(BaseModel):
    """Request to save a deck of flashcards"""
    user_id: str = Field(..., description="User ID from Clerk")
    topic: str = Field(..., description="Topic (e.g., 'greetings', 'family')")
    title: str = Field(..., description="Deck title (e.g., 'My Greetings Cards')")
    card_type: str = Field(default="custom", description="Type: 'default' or 'custom'")
    cards: list[FlashcardCard] = Field(..., description="List of flashcards to save")


class SaveDeckResponse(BaseModel):
    """Response after saving a deck"""
    deck_id: str = Field(..., description="UUID of the saved deck")
    message: str = Field(..., description="Success message")


class FlashcardProgressInfo(BaseModel):
    """Progress information for a single flashcard"""
    times_reviewed: int = Field(default=0, description="Number of times reviewed")
    last_reviewed: Optional[datetime] = Field(None, description="Last review timestamp")
    next_review: Optional[datetime] = Field(None, description="Next review timestamp")
    confidence: int = Field(default=1, description="Confidence level (1=hard, 2=good, 3=easy)")


class FlashcardWithProgress(BaseModel):
    """Flashcard with user progress"""
    id: str = Field(..., description="Flashcard UUID")
    front: str
    back: str
    pronunciation: Optional[str] = None
    example: Optional[str] = None
    progress: Optional[FlashcardProgressInfo] = None


class UserDeckResponse(BaseModel):
    """Response model for a user's flashcard deck"""
    id: str = Field(..., description="Deck UUID")
    topic: str
    title: str
    card_type: str
    total_cards: int = Field(..., description="Total cards in deck")
    cards_reviewed: int = Field(default=0, description="Cards reviewed at least once")
    cards_due: int = Field(default=0, description="Cards due for review today")
    created_at: datetime


class UserDecksResponse(BaseModel):
    """Response model for listing user's decks"""
    decks: list[UserDeckResponse]


class DeckCardsResponse(BaseModel):
    """Response model for getting cards in a deck"""
    deck_id: str
    topic: str
    title: str
    cards: list[FlashcardWithProgress]


class ReviewCardRequest(BaseModel):
    """Request to mark a card as reviewed"""
    user_id: str = Field(..., description="User ID from Clerk")
    flashcard_id: str = Field(..., description="Flashcard UUID")
    confidence: int = Field(..., ge=1, le=3, description="Confidence: 1=hard, 2=good, 3=easy")
    quality: Optional[int] = Field(
        None,
        ge=0,
        le=5,
        description="Optional SM-2 quality used by current clients",
    )


class ReviewCardResponse(BaseModel):
    """Response after reviewing a card"""
    next_review: datetime = Field(..., description="When to review this card next")
    message: str = Field(..., description="Feedback message")
    days_until_next: int = Field(..., description="Days until next review")


class FlashcardReviewContent(BaseModel):
    """Minimum non-sensitive card snapshot for a due-review queue."""

    front: str = Field(..., min_length=1, max_length=500)
    back: str = Field(..., min_length=1, max_length=1000)
    pronunciation: Optional[str] = Field(None, max_length=500)
    example: Optional[str] = Field(None, max_length=2000)
    source_kind: str = Field(default="curated", max_length=32)


class SpacedRepetitionReviewRequest(BaseModel):
    """Record a review in the canonical spaced-repetition scheduler."""

    card_id: str = Field(..., min_length=1, max_length=255)
    deck_id: str = Field(..., min_length=1, max_length=255)
    quality: int = Field(..., ge=0, le=5)
    content: Optional[FlashcardReviewContent] = None


# Message Feedback Models

class MessageFeedbackRequest(BaseModel):
    """Request to submit feedback on a message"""
    message_id: Optional[str] = Field(None, description="Message UUID (if available)")
    conversation_id: Optional[str] = Field(None, description="Conversation UUID")
    feedback_type: str = Field(..., description="Feedback type: 'up' or 'down'", pattern="^(up|down)$")
    user_query: Optional[str] = Field(None, description="The user's query")
    bot_response: Optional[str] = Field(None, description="The bot's response")


class MessageFeedbackResponse(BaseModel):
    """Response after submitting feedback"""
    status: str = Field(..., description="Status message")
    feedback_id: str = Field(..., description="UUID of created feedback")


# --- Quiz Result Models ---

class QuizAnswerCreate(BaseModel):
    """Individual question answer for a quiz"""
    question_id: str = Field(..., description="Question ID (e.g., 'greet-1')")
    question_text: str = Field(..., description="The question text")
    question_type: str = Field(..., description="Question type: multiple_choice, type_answer, fill_blank")
    user_answer: str = Field(..., description="User's answer")
    correct_answer: str = Field(..., description="The correct answer")
    is_correct: bool = Field(..., description="Whether the answer was correct")
    explanation: Optional[str] = Field(None, description="Optional explanation")
    concept_id: Optional[str] = Field(
        None,
        max_length=255,
        description="Authored curated concept assessed by this question",
    )

    model_config = {"extra": "forbid"}


class QuizLearningContextCreate(BaseModel):
    """Allowlisted topic context for a curated quiz attempt."""

    topic_id: str = Field(..., min_length=1, max_length=64)
    source: Literal["lesson", "today", "topic"]
    assessment_id: Optional[str] = Field(None, max_length=128)

    model_config = {"extra": "forbid"}


class QuizResultCreate(BaseModel):
    """Request to save a quiz result"""
    category_id: str = Field(..., description="Quiz category ID (e.g., 'greetings')")
    category_title: Optional[str] = Field(None, description="Human-readable category title")
    score: int = Field(..., ge=0, description="Number of correct answers")
    total: int = Field(..., gt=0, description="Total number of questions")
    time_spent_seconds: Optional[int] = Field(None, description="Time spent on quiz in seconds")
    answers: Optional[list[QuizAnswerCreate]] = Field(
        None,
        max_length=100,
        description="Individual question answers",
    )
    client_attempt_id: Optional[UUID] = Field(
        None,
        description="Client-generated idempotency key for this completed attempt",
    )
    learning_context: Optional[QuizLearningContextCreate] = None

    model_config = {"extra": "forbid"}


class QuizAnswerResponse(BaseModel):
    """Response model for a single quiz answer"""
    id: str = Field(..., description="Answer UUID")
    question_id: str = Field(..., description="Question ID")
    question_text: str = Field(..., description="The question text")
    question_type: str = Field(..., description="Question type")
    user_answer: str = Field(..., description="User's answer")
    correct_answer: str = Field(..., description="The correct answer")
    is_correct: bool = Field(..., description="Whether the answer was correct")
    explanation: Optional[str] = Field(None, description="Optional explanation")
    concept_id: Optional[str] = Field(None, description="Authored curated concept ID")


class QuizResultResponse(BaseModel):
    """Response model for a single quiz result"""
    id: str = Field(..., description="Quiz result UUID")
    category_id: str = Field(..., description="Quiz category ID")
    category_title: Optional[str] = Field(None, description="Human-readable category title")
    score: int = Field(..., description="Number of correct answers")
    total: int = Field(..., description="Total number of questions")
    percentage: float = Field(..., description="Score percentage")
    time_spent_seconds: Optional[int] = Field(None, description="Time spent on quiz")
    created_at: datetime = Field(..., description="When the quiz was taken")
    learning_topic_id: Optional[str] = Field(None, description="Connected learning topic")
    learning_source: Optional[str] = Field(None, description="Lesson, Today, or topic launch source")
    assessment_id: Optional[str] = Field(None, description="Stable assessment identity")


class QuizResultDetailResponse(BaseModel):
    """Response model for a quiz result with answers"""
    id: str = Field(..., description="Quiz result UUID")
    category_id: str = Field(..., description="Quiz category ID")
    category_title: Optional[str] = Field(None, description="Human-readable category title")
    score: int = Field(..., description="Number of correct answers")
    total: int = Field(..., description="Total number of questions")
    percentage: float = Field(..., description="Score percentage")
    time_spent_seconds: Optional[int] = Field(None, description="Time spent on quiz")
    created_at: datetime = Field(..., description="When the quiz was taken")
    learning_topic_id: Optional[str] = Field(None, description="Connected learning topic")
    learning_source: Optional[str] = Field(None, description="Lesson, Today, or topic launch source")
    assessment_id: Optional[str] = Field(None, description="Stable assessment identity")
    answers: list[QuizAnswerResponse] = Field(default=[], description="Individual question answers")


class QuizStatsResponse(BaseModel):
    """Response model for user's quiz statistics"""
    total_quizzes: int = Field(..., description="Total quizzes taken")
    average_score: float = Field(..., description="Average score percentage")
    best_category: Optional[str] = Field(None, description="Best performing category ID")
    best_category_title: Optional[str] = Field(None, description="Best performing category title")
    best_category_percentage: Optional[float] = Field(None, description="Best category average percentage")
    recent_results: list[QuizResultResponse] = Field(default=[], description="Recent quiz results")


# --- Game Result Models ---

class LearningContextCreate(BaseModel):
    """Allowlisted learning context; never contains answers or learner-entered text."""
    topic_id: str = Field(..., min_length=1, max_length=64)
    source: Literal["lesson", "today", "topic"]
    concept_ids: list[str] = Field(default_factory=list, max_length=20)

    model_config = {"extra": "forbid"}


class GameResultCreate(BaseModel):
    """Request to save a game result"""
    game_type: str = Field(..., description="Game type (e.g., 'memory_match')")
    mode: Optional[str] = Field(None, description="Game mode ('beginner' or 'challenge')")
    category_id: str = Field(..., description="Category ID (e.g., 'greetings')")
    category_title: Optional[str] = Field(None, description="Human-readable category title")
    difficulty: Optional[str] = Field(None, description="Difficulty level ('easy', 'medium', 'hard')")
    score: int = Field(..., ge=0, description="Calculated score")
    moves: Optional[int] = Field(None, description="Number of moves (for memory match)")
    pairs: Optional[int] = Field(None, description="Number of pairs matched")
    time_seconds: Optional[int] = Field(None, description="Time to complete in seconds")
    stars: Optional[int] = Field(None, ge=0, le=3, description="Star rating (0-3)")
    client_attempt_id: Optional[UUID] = Field(
        None,
        description="Client-generated idempotency key for a contextual game round",
    )
    learning_context: Optional[LearningContextCreate] = Field(
        None,
        description="Privacy-minimized lesson or Today context for concept progress",
    )


class GameResultResponse(BaseModel):
    """Response model for a single game result"""
    id: str = Field(..., description="Game result UUID")
    game_type: str = Field(..., description="Game type")
    mode: Optional[str] = Field(None, description="Game mode")
    category_id: str = Field(..., description="Category ID")
    category_title: Optional[str] = Field(None, description="Human-readable category title")
    difficulty: Optional[str] = Field(None, description="Difficulty level")
    score: int = Field(..., description="Calculated score")
    moves: Optional[int] = Field(None, description="Number of moves")
    pairs: Optional[int] = Field(None, description="Number of pairs")
    time_seconds: Optional[int] = Field(None, description="Time to complete")
    stars: Optional[int] = Field(None, description="Star rating")
    created_at: datetime = Field(..., description="When the game was played")


class GameStatsResponse(BaseModel):
    """Response model for user's game statistics"""
    total_games: int = Field(..., description="Total games played")
    average_score: float = Field(..., description="Average score")
    average_stars: float = Field(..., description="Average star rating")
    best_category: Optional[str] = Field(None, description="Best performing category ID")
    best_category_title: Optional[str] = Field(None, description="Best performing category title")
    best_category_score: Optional[float] = Field(None, description="Best category average score")
    recent_results: list[GameResultResponse] = Field(default=[], description="Recent game results")


# --- Usage Tracking Models (for Freemium Limits) ---

class UsageResponse(BaseModel):
    """Response model for user's daily usage"""
    chat_count: int = Field(..., description="Chat messages sent today")
    game_count: int = Field(..., description="Games played today")
    quiz_count: int = Field(..., description="Quizzes taken today")
    chat_limit: int = Field(..., description="Daily chat limit")
    game_limit: int = Field(..., description="Daily game limit")
    quiz_limit: int = Field(..., description="Daily quiz limit")
    is_premium: bool = Field(..., description="Whether user has premium subscription")


class UsageIncrementResponse(BaseModel):
    """Response after incrementing usage"""
    success: bool = Field(..., description="Whether the action was allowed")
    new_count: int = Field(..., description="New usage count after increment")
    limit: int = Field(..., description="Daily limit for this feature")
    remaining: int = Field(..., description="Remaining uses today")
    is_premium: bool = Field(..., description="Whether user has premium subscription")


class MeResponse(BaseModel):
    """What the page needs to know about the person signed in"""
    admin: bool = Field(..., description="Can open the admin page")
    owner: bool = Field(..., description="Named as an owner in the server's settings")
    banned: bool = Field(..., description="Can sign in, manage their plan and delete their account, and nothing else")
    premium: Optional[bool] = Field(..., description="Null when it can't be told: show neither Free nor an upgrade")
    premium_from: Optional[str] = Field(None, description="friends_family, given, gift or plan")
    plan_name: Optional[str] = Field(None, description="The paid plan's name")
    gift_ends_at: Optional[str] = Field(None, description="When the gift for everyone ends; ask again then")


# --- Admin Dashboard Models ---

class StatComparison(BaseModel):
    """Comparison data for a stat (this week vs last week)"""
    current: int = Field(..., description="Current period value")
    previous: int = Field(..., description="Previous period value")
    change: int = Field(..., description="Absolute change (current - previous)")
    change_percent: Optional[float] = Field(None, description="Percentage change")


class ActivityItem(BaseModel):
    """Single activity item for activity feed"""
    id: str = Field(..., description="Unique ID for the activity")
    type: str = Field(..., description="Activity type: chat, quiz, game, lesson")
    user_id: str = Field(..., description="User who performed the action")
    user_name: str = Field(..., description="Display name of user")
    user_image: Optional[str] = Field(None, description="User avatar URL")
    description: str = Field(..., description="Human-readable description")
    detail: Optional[str] = Field(None, description="Additional detail (score, stars, etc)")
    timestamp: datetime = Field(..., description="When the activity occurred")


class AdminStatsResponse(BaseModel):
    """Response model for admin dashboard stats"""
    total_users: int = Field(..., description="Total number of users")
    premium_users: int = Field(..., description="Number of premium users")
    free_users: int = Field(..., description="Number of free users")
    whitelisted_users: int = Field(..., description="Number of whitelisted users")
    active_today: int = Field(..., description="Users active today")
    total_conversations: int = Field(..., description="Total conversations")
    total_messages: int = Field(..., description="Total messages sent")
    total_quiz_attempts: int = Field(..., description="Total quiz attempts")
    total_game_plays: int = Field(..., description="Total game plays")
    
    # Weekly comparison data
    messages_this_week: Optional[StatComparison] = Field(None, description="Messages this week vs last week")
    quizzes_this_week: Optional[StatComparison] = Field(None, description="Quizzes this week vs last week")
    games_this_week: Optional[StatComparison] = Field(None, description="Games this week vs last week")
    new_users_this_week: Optional[StatComparison] = Field(None, description="New users this week vs last week")
    active_users_this_week: Optional[StatComparison] = Field(None, description="Active users this week vs last week")
    
    # Engagement metrics
    avg_messages_per_user: Optional[float] = Field(None, description="Average messages per active user")
    avg_quiz_score: Optional[float] = Field(None, description="Average quiz score (percentage)")
    avg_games_per_user: Optional[float] = Field(None, description="Average games played per active user")
    avg_quizzes_per_user: Optional[float] = Field(None, description="Average quizzes per active user")
    users_with_messages: Optional[int] = Field(None, description="Users who have sent at least 1 message")
    users_with_games: Optional[int] = Field(None, description="Users who have played at least 1 game")
    users_with_quizzes: Optional[int] = Field(None, description="Users who have taken at least 1 quiz")
    
    # Feature adoption (percentage of total users)
    chat_adoption_pct: Optional[float] = Field(None, description="% of users who have used chat")
    games_adoption_pct: Optional[float] = Field(None, description="% of users who have played games")
    quizzes_adoption_pct: Optional[float] = Field(None, description="% of users who have taken quizzes")
    learning_path_adoption_pct: Optional[float] = Field(None, description="% of users who have started learning path")
    users_with_lessons: Optional[int] = Field(None, description="Users who have started at least 1 lesson")
    
    # Top users
    top_users: Optional[list] = Field(None, description="Top 5 most active users")
    
    # Retention metrics
    dau: Optional[int] = Field(None, description="Daily Active Users (today)")
    wau: Optional[int] = Field(None, description="Weekly Active Users (last 7 days)")
    mau: Optional[int] = Field(None, description="Monthly Active Users (last 30 days)")
    dau_mau_ratio: Optional[float] = Field(None, description="DAU/MAU stickiness ratio (0-100%)")
    returning_users_pct: Optional[float] = Field(None, description="% of users who returned after first visit")


class AdminUserInfo(BaseModel):
    """User info for admin dashboard"""
    user_id: str = Field(..., description="Clerk user ID")
    email: Optional[str] = Field(None, description="User's email")
    first_name: Optional[str] = Field(None, description="First name")
    last_name: Optional[str] = Field(None, description="Last name")
    image_url: Optional[str] = Field(None, description="Profile image URL")
    is_premium: Optional[bool] = Field(False, description="Has Premium now, given or paid. Null when Clerk can't tell")
    is_whitelisted: bool = Field(False, description="Is whitelisted for free premium")
    is_banned: bool = Field(False, description="Is user banned")
    can_change_ban: bool = Field(False, description="Whether a ban can be set or lifted now. Never an owner's")
    role: Optional[str] = Field(None, description="User role (admin, user)")
    is_owner: bool = Field(False, description="Named as an owner in the server's settings")
    given_premium: bool = Field(False, description="Premium an admin gave, apart from Friends & Family")
    plan_name: Optional[str] = Field(None, description="Subscription plan name")
    subscription_status: Optional[str] = Field(None, description="active, canceled, past_due, etc. 'unknown' when Clerk can't tell")
    paid_until: Optional[str] = Field(None, description="When a canceled plan stops")
    created_at: Optional[str] = Field(None, description="Account creation date")
    last_sign_in: Optional[str] = Field(None, description="Last sign-in date")
    last_activity: Optional[str] = Field(None, description="Last app activity (message, quiz, game)")
    # Usage stats
    total_conversations: int = Field(0, description="Total conversations")
    total_messages: int = Field(0, description="Total messages sent")
    total_quizzes: int = Field(0, description="Total quizzes taken")
    total_games: int = Field(0, description="Total games played")
    # Today's usage
    today_chat: int = Field(0, description="Chat messages today")
    today_games: int = Field(0, description="Games played today")
    today_quizzes: int = Field(0, description="Quizzes taken today")
    # Learning preferences (from unsafeMetadata)
    skill_level: Optional[str] = Field(None, description="User's skill level (beginner, intermediate, advanced)")
    learning_goal: Optional[str] = Field(None, description="User's learning goal")
    onboarding_completed: bool = Field(False, description="Whether user has completed onboarding")


class AdminUsersResponse(BaseModel):
    """Response for admin users list"""
    users: list[AdminUserInfo] = Field(..., description="List of users")
    total: int = Field(..., description="Total number of users (for pagination)")
    page: int = Field(..., description="Current page")
    per_page: int = Field(..., description="Items per page")
    total_pages: int = Field(..., description="Total number of pages")


class AdminUserUpdateRequest(BaseModel):
    """Request to update a user's status"""
    is_premium: Optional[bool] = Field(None, description="Set premium status")
    is_whitelisted: Optional[bool] = Field(None, description="Set whitelist status")
    is_banned: Optional[bool] = Field(None, description="Ban or unban user")
    role: Optional[str] = Field(None, description="Set user role")
    plan_name: Optional[str] = Field(None, description="Set plan name (for display)")


class MemberEditRequest(BaseModel):
    """What an admin can set for a member. Only the fields that are sent change."""
    model_config = ConfigDict(extra="forbid")

    is_admin: Optional[StrictBool] = None
    friends_family: Optional[StrictBool] = None
    given_premium: Optional[StrictBool] = None
    banned: Optional[StrictBool] = None


class MemberChange(BaseModel):
    """One line of the history"""
    changed_at: datetime
    changed_by: str
    changed_by_name: Optional[str] = None
    member_id: str
    member_name: Optional[str] = None
    field: str
    new_value: bool


class AdminUserUpdateResponse(BaseModel):
    """Response after updating a user"""
    success: bool = Field(..., description="Whether update was successful")
    user: AdminUserInfo = Field(..., description="Updated user info")
    message: str = Field(..., description="Status message")


# --- Analytics Models ---

class DailyUsagePoint(BaseModel):
    """Single data point for daily usage"""
    date: str = Field(..., description="Date in YYYY-MM-DD format")
    chat_count: int = Field(0, description="Chat messages sent")
    game_count: int = Field(0, description="Games played")
    quiz_count: int = Field(0, description="Quizzes taken")
    active_users: int = Field(0, description="Unique active users")


class UsageTrendsResponse(BaseModel):
    """Response for usage trends over time"""
    period: str = Field(..., description="Period: 7d, 30d, 90d")
    data: list[DailyUsagePoint] = Field(..., description="Daily usage data points")
    totals: dict = Field(..., description="Total counts for the period")


class UserGrowthPoint(BaseModel):
    """Single data point for user growth"""
    date: str = Field(..., description="Date in YYYY-MM-DD format")
    total_users: int = Field(0, description="Cumulative total users")
    new_users: int = Field(0, description="New users that day")
    premium_users: int = Field(0, description="Premium users at that point")


class UserGrowthResponse(BaseModel):
    """Response for user growth over time"""
    period: str = Field(..., description="Period: 7d, 30d, 90d")
    data: list[UserGrowthPoint] = Field(..., description="User growth data points")


class FeatureUsageResponse(BaseModel):
    """Response for feature popularity"""
    chat_total: int = Field(0, description="Total chat messages")
    games_total: int = Field(0, description="Total games played")
    quizzes_total: int = Field(0, description="Total quizzes taken")
    conversations_total: int = Field(0, description="Total conversations")
    game_breakdown: dict = Field(..., description="Games by type")
    quiz_breakdown: dict = Field(..., description="Quizzes by category")


# --- Shared Conversations Models ---

class ShareConversationRequest(BaseModel):
    """Request to create a shared conversation link"""
    expires_in_days: Optional[int] = Field(
        None, 
        description="Optional: expire after N days (null = never expires)"
    )


class ShareConversationResponse(BaseModel):
    """Response after creating a share link"""
    share_id: str = Field(..., description="The public share ID for the URL")
    share_url: str = Field(..., description="Full shareable URL")
    expires_at: Optional[datetime] = Field(None, description="When the share expires (null = never)")
    created_at: datetime = Field(..., description="When the share was created")


class SharedConversationResponse(BaseModel):
    """Response model for viewing a shared conversation (public, no auth)"""
    share_id: str = Field(..., description="The share ID")
    title: str = Field(..., description="Conversation title")
    created_at: datetime = Field(..., description="When conversation was created")
    messages: list[MessageResponse] = Field(..., description="Conversation messages")
    view_count: int = Field(..., description="Number of times this share has been viewed")


class ShareInfoResponse(BaseModel):
    """Info about a share (for owner to manage)"""
    id: str = Field(..., description="Internal share UUID")
    share_id: str = Field(..., description="Public share ID")
    share_url: str = Field(..., description="Full shareable URL")
    conversation_id: str = Field(..., description="Conversation ID")
    conversation_title: str = Field(..., description="Conversation title")
    created_at: datetime = Field(..., description="When share was created")
    expires_at: Optional[datetime] = Field(None, description="When share expires")
    view_count: int = Field(..., description="Number of views")


# --- Learning Path Models ---

class LearningTopic(BaseModel):
    """A topic in the learning path"""
    id: str = Field(..., description="Topic ID (e.g., 'greetings')")
    title: str = Field(..., description="Display title")
    description: str = Field(..., description="Short description")
    icon: str = Field(..., description="Emoji icon")
    estimated_minutes: int = Field(..., description="Estimated time to complete")
    flashcard_category: str = Field(..., description="Maps to flashcard category")
    quiz_category: str = Field(..., description="Maps to quiz category")


class TopicProgress(BaseModel):
    """User's progress on a specific topic"""
    topic_id: str = Field(..., description="Topic ID")
    started_at: Optional[datetime] = Field(None, description="When user started this topic")
    completed_at: Optional[datetime] = Field(None, description="When user completed this topic")
    best_quiz_score: Optional[int] = Field(None, description="Best quiz score (0-100)")
    flashcards_viewed: int = Field(0, description="Number of flashcards viewed")
    last_activity_at: Optional[datetime] = Field(None, description="Last activity on this topic")


class RecommendedTopicResponse(BaseModel):
    """Response for recommended next topic"""
    recommendation_type: str = Field(..., description="'start', 'continue', 'next', 'review', or 'complete'")
    topic: Optional[LearningTopic] = Field(None, description="Recommended topic (null if all complete)")
    progress: TopicProgress = Field(None, description="User's progress on recommended topic")
    total_topics: int = Field(..., description="Total topics in beginner path")
    completed_topics: int = Field(..., description="Number of topics completed")
    message: str = Field(..., description="User-friendly message")


class TopicProgressUpdate(BaseModel):
    """Request to update progress on a topic"""
    action: str = Field(..., description="'start', 'flashcard_viewed', 'quiz_completed'")
    quiz_score: Optional[int] = Field(None, description="Quiz score if action is 'quiz_completed'")


class TopicProgressResponse(BaseModel):
    """Response after updating progress"""
    topic_id: str = Field(..., description="Topic ID")
    progress: TopicProgress = Field(..., description="Updated progress")
    is_completed: bool = Field(..., description="Whether topic is now complete")
    next_topic: Optional[LearningTopic] = Field(None, description="Next topic to do (if completed)")
