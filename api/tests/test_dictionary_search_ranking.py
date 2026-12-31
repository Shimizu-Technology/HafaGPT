import inspect
import io
import threading
import time

import pytest
from fastapi.testclient import TestClient

from api import dictionary_service
from api.dictionary_service import DictionaryService, normalize_chamorro
from api.vocabulary_records import create_vocabulary_records_router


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


@pytest.mark.parametrize('query,leads,same_spelling', [
    ('no', ["åhe'", "åhi'"], 'no'),
    ('ten', ['dies'], 'ten'),
    ('mango', ['mångga'], "mango'"),
])
def test_an_everyday_english_word_leads_with_its_chamorro(query, leads, same_spelling):
    """"no" is also spelled like a Chamorro word. That word follows the ones that mean no."""

    found = [word['chamorro'] for word in DictionaryService().search(query)]
    assert found[:len(leads)] == leads
    assert same_spelling in found[len(leads):]


@pytest.mark.parametrize('query,lead', [
    ('mom', 'nåna'), ('son', 'låhi'), ('buy', 'fåhan'), ('love', 'guaiya'), ('help', 'åyuda'), ('White', "å'paka'"),
])
def test_each_english_word_a_lesson_lists_leads_with_the_word_it_teaches(query, lead):
    """The lessons list "Mother / mom" together, and "I buy" as *Hu fåhan*."""

    assert DictionaryService().search(query)[0]['chamorro'] == lead


@pytest.mark.parametrize('query', ["mango'", 'mango’', " Mango' "])
def test_a_glottal_stop_means_the_chamorro_word(query):
    """*mango'* is turmeric. Only plain "mango" is the English word."""

    assert DictionaryService().search(query)[0]['chamorro'] == "mango'"


def test_a_chamorro_word_no_lesson_teaches_in_english_still_leads():
    assert DictionaryService().search('chat')[0]['chamorro'] == 'chat'


def test_a_search_reads_the_prepared_forms(monkeypatch):
    """Each search used to read all 20,000 entries again, which took most of a second."""

    service = DictionaryService()
    service.warm_search()
    monkeypatch.setattr(dictionary_service, 'definition_gloss_segments', None)
    assert service.search('water')
    assert service.search('hanom')[0]['chamorro'] in {'hånom', 'hånum'}


@pytest.fixture
def app(monkeypatch):
    monkeypatch.setenv('OPENAI_API_KEY', 'test-key')
    monkeypatch.setenv('OPENROUTER_API_KEY', 'test-key')
    from api.main import app

    return app


def test_vocabulary_routes_do_not_hold_up_other_requests(app):
    """A plain function runs in a worker thread, so the event loop stays free."""

    routes = [
        route for route in [*app.routes, *create_vocabulary_records_router().routes]
        if getattr(route, 'path', '').startswith('/api/vocabulary/')
    ]
    assert len({route.path for route in routes}) == 9
    assert [route.path for route in routes if inspect.iscoroutinefunction(route.endpoint)] == []


@pytest.mark.parametrize('unreadable', [
    'revised_and_updated_chamorro_dictionary.json', 'chamoru_info_dictionary.json',
])
def test_a_failed_read_is_tried_again(app, monkeypatch, unreadable):
    """An empty dictionary used to be kept, so every search found nothing until a restart."""

    monkeypatch.setattr(DictionaryService, '_instance', None)
    monkeypatch.setattr(dictionary_service, '_dictionary_service', None)
    dictionary_service._search_reference_words.cache_clear()
    real_open = io.open

    def failing_open(file, *args, **kwargs):
        if str(file).endswith(unreadable):
            raise OSError('disk')
        return real_open(file, *args, **kwargs)

    client = TestClient(app)
    paths = [
        '/api/vocabulary/search?q=water', '/api/vocabulary/categories', '/api/vocabulary/categories/greetings',
        '/api/vocabulary/word/h%C3%A5nom', '/api/vocabulary/stats', '/api/vocabulary/flashcards/greetings',
        '/api/vocabulary/word-of-the-day', '/api/vocabulary/quiz/greetings',
        f'/api/vocabulary/words/{dictionary_service.dictionary_word_id("chacha")}',
    ]
    with monkeypatch.context() as failing:
        failing.setattr('builtins.open', failing_open)
        failing.setattr('io.open', failing_open)
        assert {path: client.get(path).status_code for path in paths} == dict.fromkeys(paths, 503)
        assert DictionaryService._instance is None

    assert client.get(paths[0]).json()['results']
    assert {path: client.get(path).status_code for path in paths} == dict.fromkeys(paths, 200)


def test_searches_that_arrive_together_build_the_index_once(monkeypatch):
    service = DictionaryService()
    monkeypatch.setattr(service, '_search_entries', None)
    prepare, prepared = dictionary_service._search_forms, []

    def counted(entry):
        prepared.append(entry['word_id'])
        return prepare(entry)

    monkeypatch.setattr(dictionary_service, '_search_forms', counted)
    searches = [threading.Thread(target=service.search, args=('water',)) for _ in range(3)]
    for search in searches:
        search.start()
    for search in searches:
        search.join()
    assert len(prepared) == len(service._search_index)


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
