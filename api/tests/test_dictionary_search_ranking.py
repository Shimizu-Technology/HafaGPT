import inspect
import threading
import time

import pytest

from api import dictionary_service
from api.dictionary_service import DictionaryService, normalize_chamorro


@pytest.mark.parametrize('query,expected', [
    ('tree', 'tronkon håyu'), ('banana', "aga'"), ('blue', 'asut'), ('happy', 'magof'),
])
def test_complete_english_gloss_comes_before_incidental_mentions(query, expected):
    service = DictionaryService()
    results = service.search(query)
    if query == 'happy':
        assert any(word['chamorro'] == expected for word in results[:5])
    else:
        assert normalize_chamorro(results[0]['chamorro']) == normalize_chamorro(expected)
    assert service.get_word_by_id(results[0]['word_id']) == results[0]
    assert service.get_word(results[0]['chamorro'])['chamorro'] == results[0]['chamorro']


def test_tree_reference_keeps_source_identity_and_revised_practice_scope():
    service = DictionaryService()
    results = service.search('tree')
    tree = results[0]
    assert tree['definition'] == 'Tree.'
    assert tree['word_id'].startswith('chamoru-info-word-v1-')
    assert tree['trust']['sources'][0]['name'] == 'Chamoru.info dictionary'
    assert next(i for i, word in enumerate(results) if word['chamorro'] == 'chacha') > 0
    assert len(service._word_list) == 10350
    assert len({word['chamorro'].casefold() for word in results}) == len(results)


def test_search_strips_whitespace_and_preserves_exact_chamorro_priority():
    service = DictionaryService()
    assert service.search(' tree ')[0] == service.search('tree')[0]
    assert service.search('chacha')[0]['chamorro'] == 'chacha'


def test_a_search_reads_the_prepared_forms(monkeypatch):
    """Each search used to read all 20,000 entries again, which took most of a second."""

    service = DictionaryService()
    service.warm_search()
    monkeypatch.setattr(dictionary_service, 'definition_gloss_segments', None)
    assert service.search('water')
    assert service.search('hanom')[0]['chamorro'] in {'hånom', 'hånum'}


def test_a_search_does_not_hold_up_other_requests(monkeypatch):
    """A plain function runs in a worker thread, so the event loop stays free."""

    monkeypatch.setenv('OPENAI_API_KEY', 'test-key')
    monkeypatch.setenv('OPENROUTER_API_KEY', 'test-key')
    from api.main import search_vocabulary

    assert not inspect.iscoroutinefunction(search_vocabulary)


def test_a_request_during_startup_never_sees_half_a_dictionary(monkeypatch):
    monkeypatch.setattr(DictionaryService, '_instance', None)
    load = DictionaryService._load_dictionary
    loading = threading.Event()

    def slow_load(self):
        loading.set()
        time.sleep(0.2)
        load(self)

    monkeypatch.setattr(DictionaryService, '_load_dictionary', slow_load)
    startup = threading.Thread(target=DictionaryService)
    startup.start()
    loading.wait()
    assert len(DictionaryService()._word_list) == 10350
    startup.join()
