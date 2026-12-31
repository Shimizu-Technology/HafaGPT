"""Leon approved corrected Chamorro lines on Dec 31, 2026. No API copy may bring the old forms back."""

import re
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1]
OLD_FORMS = re.compile(
    r"hu na'an-hu|manelebra|\bi haligi i pilon|manrespeta|estuktut|un fangågao"
    r"|agupa'\W{1,30}(english\W{1,5})?right\b|tatatmånu\?\W{1,30}(english\W{1,5})?what do you have",
    re.IGNORECASE,
)


def test_the_api_has_no_copy_of_the_old_forms():
    """The published dictionaries and third-party stories in data/ and dictionary_data/ stay as they were published."""

    files = [
        path
        for folder in ("api", "src", "scripts", "language_content", "audio_generation")
        for path in (API_ROOT / folder).rglob("*")
        if path.suffix in {".py", ".json", ".md", ".txt"}
    ]
    assert len(files) > 80
    found = {
        str(path.relative_to(API_ROOT)): match.group(0)
        for path in files
        if (match := OLD_FORMS.search(path.read_text(encoding="utf-8").replace("\\'", "'").replace("’", "'")))
    }
    assert found == {}
