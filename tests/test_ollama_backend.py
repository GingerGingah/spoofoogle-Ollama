"""Synthetic native Ollama adapter tests; no network or Home Assistant actions."""
import json, os, tempfile, unittest
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock, Mock, patch

import ai_backend_settings as settings
import ollama_backend as ollama


def tool(name='ha_get_state', read_only=True):
    return NS(name=name, description='Synthetic test tool',
              inputSchema={'type': 'object', 'properties': {'entity_id': {'type': 'string'}},
                           'required': ['entity_id'], 'additionalProperties': False},
              annotations=NS(readOnlyHint=read_only))


def call(name='ha_get_state', args=None):
    return {'function': {'name': name, 'arguments': args or {'entity_id': 'light.synthetic'}}}


def response(content='', calls=None):
    return NS(raise_for_status=Mock(), json=Mock(return_value={
        'message': {'role': 'assistant', 'content': content, **({'tool_calls': calls} if calls is not None else {})}
    }))


def result(success=True):
    return NS(isError=not success, structuredContent={'state': 'on', 'success': success},
              content=[])


def stats():
    return {'api_requests': 0, 'tool_calls': 0, 'mcp_seconds': 0.0,
            'tools': [], 'action_started': False}


class OllamaUrlTests(unittest.TestCase):
    def test_private_lan_and_loopback_addresses_are_accepted(self):
        self.assertEqual(ollama.validate_base_url('http://192.168.0.31:11434/'),
                         'http://192.168.0.31:11434')
        self.assertEqual(ollama.validate_base_url('http://127.0.0.1:11434'),
                         'http://127.0.0.1:11434')
        self.assertEqual(ollama.validate_base_url('http://192.168.0.31'),
                         'http://192.168.0.31:11434')

    def test_public_hosts_and_unsafe_url_parts_are_rejected(self):
        for value in ('https://192.168.0.31:11434', 'http://example.com:11434',
                      'http://8.8.8.8:11434', 'http://192.168.0.31:11434/path',
                      'http://user:pass@192.168.0.31:11434',
                      'http://192.168.0.31:11434/?token=x'):
            with self.subTest(value=value), self.assertRaises(ValueError):
                ollama.validate_base_url(value)


class OllamaToolLoopTests(unittest.IsolatedAsyncioTestCase):
    async def test_plain_answer_is_returned(self):
        client = NS(post=AsyncMock(return_value=response('Four.')))
        value = await ollama.run_turn(client, None, [],
            {'model': 'gemma4:12b'}, 'system', [], stats())
        self.assertEqual(value, 'Four.')
        payload = client.post.call_args.kwargs['json']
        self.assertEqual(payload['model'], 'gemma4:12b')
        self.assertFalse(payload['stream'])
        self.assertEqual(payload['messages'][0], {'role': 'system', 'content': 'system'})

    async def test_native_tool_call_executes_locally_and_returns_tool_result(self):
        client = NS(post=AsyncMock(side_effect=[
            response(calls=[call()]), response('The light is on.')
        ]))
        session = NS(call_tool=AsyncMock(return_value=result()))
        counts = stats()
        value = await ollama.run_turn(client, session, [tool()],
            {'model': 'gemma4:12b'}, 'system', [], counts)
        self.assertEqual(value, 'The light is on.')
        session.call_tool.assert_awaited_once_with('ha_get_state', {'entity_id': 'light.synthetic'})
        self.assertEqual(counts['api_requests'], 2)
        sent = client.post.call_args_list[0].kwargs['json']
        self.assertEqual(sent['tools'][0]['function']['name'], 'ha_get_state')
        messages = client.post.call_args_list[1].kwargs['json']['messages']
        self.assertTrue(any(item.get('role') == 'tool' and item.get('tool_name') == 'ha_get_state' and 'on' in item['content'] for item in messages))

    async def test_duplicate_write_is_dispatched_only_once(self):
        write_tool = tool('ha_call_service', read_only=False)
        client = NS(post=AsyncMock(side_effect=[
            response(calls=[call('ha_call_service'), call('ha_call_service')]),
            response('Done.')
        ]))
        session = NS(call_tool=AsyncMock(return_value=result()))
        await ollama.run_turn(client, session, [write_tool],
            {'model': 'gemma4:12b'}, 'system', [], stats())
        session.call_tool.assert_awaited_once()

    async def test_unknown_tool_is_blocked(self):
        client = NS(post=AsyncMock(return_value=response(calls=[call('ha_restart')])))
        session = NS(call_tool=AsyncMock())
        with self.assertRaises(ValueError):
            await ollama.run_turn(client, session, [tool()],
                {'model': 'gemma4:12b'}, 'system', [], stats())
        session.call_tool.assert_not_awaited()

    async def test_failed_tool_stops_following_calls(self):
        client = NS(post=AsyncMock(return_value=response(calls=[
            call('ha_call_service'), call('ha_call_service')
        ])))
        session = NS(call_tool=AsyncMock(return_value=result(False)))
        with self.assertRaises(RuntimeError):
            await ollama.run_turn(client, session, [tool('ha_call_service', False)],
                {'model': 'gemma4:12b'}, 'system', [], stats())
        session.call_tool.assert_awaited_once()


class OllamaSettingsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / 'app'
        self.root.mkdir()
        env = patch.dict(os.environ, {}, clear=True)
        env.start()
        self.addCleanup(env.stop)
        mcp = patch.object(settings, 'mcp_connection', side_effect=ValueError)
        mcp.start()
        self.addCleanup(mcp.stop)

    def save(self, **changes):
        return settings.save(self.root, {
            'expected_revision': settings.public_state(self.root)['revision'], **changes
        })

    def test_ollama_is_checked_before_becoming_active(self):
        check = {'ok': True, 'provider': 'ollama', 'model': 'gemma4:12b',
                 'fingerprint': settings._fingerprint([
                     'http://192.168.0.31:11434', 'gemma4:12b', {}
                 ])}
        with patch('ai_backend_settings.optional_mcp_connection', return_value=None), \
             patch('ollama_backend.check_connection', return_value=check) as verify:
            state = self.save(backend='ollama', base_url='http://192.168.0.31:11434',
                              model='gemma4:12b')
        self.assertEqual(state['backend'], 'ollama')
        self.assertTrue(state['connection_check']['ok'])
        verify.assert_called_once()

    def test_failed_ollama_check_preserves_codex_selection(self):
        with patch('ai_backend_settings.optional_mcp_connection', return_value=None), \
             patch('ollama_backend.check_connection', side_effect=ValueError('Synthetic failure')):
            with self.assertRaises(ValueError):
                self.save(backend='ollama', base_url='http://192.168.0.31:11434',
                          model='gemma4:12b')
        self.assertEqual(settings.config(self.root)['backend'], 'codex')

    def test_ollama_configuration_does_not_require_or_expose_api_key(self):
        with patch('ai_backend_settings.optional_mcp_connection', return_value=None), \
             patch('ollama_backend.check_connection', return_value={'ok': True, 'fingerprint':
                   settings._fingerprint(['http://192.168.0.31:11434', 'gemma4:12b', {}])}):
            state = self.save(backend='ollama', base_url='http://192.168.0.31:11434',
                              model='gemma4:12b')
        self.assertFalse(state['api_key_configured'])
        serialized = json.dumps(state)
        self.assertNotIn('OPENAI_API_KEY', serialized)
        self.assertNotIn('DEEPSEEK_API_KEY', serialized)
        self.assertFalse(state['providers']['openai']['api_key_configured'])
        self.assertFalse(state['providers']['deepseek']['api_key_configured'])
        self.assertEqual(settings.config(self.root)['base_url'], 'http://192.168.0.31:11434')


class OllamaRoutingTests(unittest.TestCase):
    def test_local_home_assistant_has_priority_and_history_is_preserved(self):
        import speech_pipeline
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'assistant_backend.json').write_text('{"backend":"ollama"}')
            history = [{'role': 'user', 'content': 'Earlier'}, {'role': 'assistant', 'content': 'Answer'}]
            with patch.object(speech_pipeline, 'ROOT', root), \
                 patch('ha_catalog_sync.handle', return_value=None), \
                 patch('local_music.handle', return_value=None), \
                 patch('mini_timers.handle', return_value=None), \
                 patch('ha_local_assist.handle', return_value=None), \
                 patch('ollama_backend.answer', return_value='Local model answer') as remote:
                self.assertEqual(speech_pipeline.answer('A question', history=history), 'Local model answer')
                remote.assert_called_once_with('A question', history=history)
            with patch.object(speech_pipeline, 'ROOT', root), \
                 patch('ha_catalog_sync.handle', return_value=None), \
                 patch('local_music.handle', return_value=None), \
                 patch('mini_timers.handle', return_value=None), \
                 patch('ha_local_assist.handle', return_value='Done.') as local, \
                 patch('ollama_backend.answer') as remote:
                self.assertEqual(speech_pipeline.answer('Turn on the light'), 'Done.')
                remote.assert_not_called()


if __name__ == '__main__':
    unittest.main()
