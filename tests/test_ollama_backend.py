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


def pc_tool():
    return NS(name='create_text_file', description='Create the approved one-off Windows Desktop test file',
              inputSchema={'type': 'object',
                           'properties': {'filename': {'type': 'string'}, 'content': {'type': 'string'}},
                           'required': ['filename', 'content'], 'additionalProperties': False},
              annotations=NS(readOnlyHint=False))


def pc_call(args=None):
    return call('create_text_file', args or {'filename': 'hello.txt', 'content': 'hello'})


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
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.pc_root = (Path(self.temp.name) / 'runtime' / 'device_agents' /
                        ollama.PC_DEVICE_KEY / 'app')
        self.pc_root.mkdir(parents=True)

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


    async def test_pc_tool_is_exposed_and_routed_to_independent_session(self):
        client = NS(post=AsyncMock(side_effect=[
            response(calls=[pc_call()]), response('The test file was created.')
        ]))
        ha_session = NS(call_tool=AsyncMock(return_value=result()))
        pc_session = NS(call_tool=AsyncMock(return_value=result()))
        counts = stats()
        answer = await ollama.run_turn(client, ha_session, [tool()],
            {'model': 'gemma4:12b'}, 'system', [], counts,
            pc_session=pc_session, pc_available=[pc_tool()], pc_root=self.pc_root)
        self.assertEqual(answer, 'The test file was created.')
        pc_session.call_tool.assert_awaited_once_with(
            'create_text_file', {'filename': 'hello.txt', 'content': 'hello'})
        ha_session.call_tool.assert_not_awaited()
        offered = client.post.call_args_list[0].kwargs['json']['tools']
        self.assertIn('create_text_file', [item['function']['name'] for item in offered])
        self.assertEqual(counts['tools'][0]['server'], 'windows-pc')
        self.assertTrue(counts['action_started'])

    async def test_home_assistant_discovery_never_discovers_pc_tools(self):
        client = NS(post=AsyncMock(side_effect=[
            response(calls=[call('ha_discover_tools', {'query': 'create_text_file'})]),
            response(calls=[pc_call()]),
            response('Done.')
        ]))
        ha_session = NS(call_tool=AsyncMock())
        pc_session = NS(call_tool=AsyncMock(return_value=result()))
        await ollama.run_turn(client, ha_session, [tool()],
            {'model': 'gemma4:12b'}, 'system', [], stats(),
            pc_session=pc_session, pc_available=[pc_tool()], pc_root=self.pc_root)
        discovery_reply = next(item for item in client.post.call_args_list[1].kwargs['json']['messages']
                               if item.get('role') == 'tool' and item.get('tool_name') == 'ha_discover_tools')
        self.assertEqual(json.loads(discovery_reply['content'])['enabled_tools'], [])
        ha_session.call_tool.assert_not_awaited()
        pc_session.call_tool.assert_awaited_once()

    async def test_pc_tool_rejects_anything_outside_exact_one_off_arguments(self):
        invalid = [
            {'filename': 'other.txt', 'content': 'hello'},
            {'filename': 'hello.txt', 'content': 'other'},
            {'filename': 'hello.txt', 'content': 'hello', 'extra': 'no'},
            {'filename': '../hello.txt', 'content': 'hello'},
        ]
        for args in invalid:
            with self.subTest(args=args):
                client = NS(post=AsyncMock(return_value=response(calls=[pc_call(args)])))
                pc_session = NS(call_tool=AsyncMock())
                with self.assertRaises(ValueError):
                    await ollama.run_turn(client, None, [],
                        {'model': 'gemma4:12b'}, 'system', [], stats(),
                        pc_session=pc_session, pc_available=[pc_tool()], pc_root=self.pc_root)
                pc_session.call_tool.assert_not_awaited()

    async def test_pc_tool_name_collision_with_home_assistant_fails_closed(self):
        client = NS(post=AsyncMock(return_value=response(calls=[pc_call()])))
        ha_session = NS(call_tool=AsyncMock())
        pc_session = NS(call_tool=AsyncMock())
        with self.assertRaises(ValueError):
            await ollama.run_turn(client, ha_session, [tool('create_text_file')],
                {'model': 'gemma4:12b'}, 'system', [], stats(),
                pc_session=pc_session, pc_available=[pc_tool()], pc_root=self.pc_root)
        ha_session.call_tool.assert_not_awaited()
        pc_session.call_tool.assert_not_awaited()

    async def test_duplicate_pc_write_is_dispatched_only_once(self):
        client = NS(post=AsyncMock(side_effect=[
            response(calls=[pc_call(), pc_call()]), response('Done.')
        ]))
        pc_session = NS(call_tool=AsyncMock(return_value=result()))
        await ollama.run_turn(client, None, [],
            {'model': 'gemma4:12b'}, 'system', [], stats(),
            pc_session=pc_session, pc_available=[pc_tool()], pc_root=self.pc_root)
        pc_session.call_tool.assert_awaited_once()

    async def test_failed_pc_tool_stops_following_calls_and_marks_action_unconfirmed(self):
        client = NS(post=AsyncMock(return_value=response(calls=[pc_call(), pc_call()])))
        pc_session = NS(call_tool=AsyncMock(return_value=result(False)))
        counts = stats()
        with self.assertRaises(RuntimeError):
            await ollama.run_turn(client, None, [],
                {'model': 'gemma4:12b'}, 'system', [], counts,
                pc_session=pc_session, pc_available=[pc_tool()], pc_root=self.pc_root)
        pc_session.call_tool.assert_awaited_once()
        self.assertTrue(counts['action_started'])


    def test_pc_test_request_requires_explicit_filename_and_content(self):
        self.assertTrue(ollama.pc_test_requested(
            'Create hello.txt on my Desktop with the content hello'))
        for request in ('Do it', 'Create notes.txt with hello',
                        'What is on my Desktop?', 'Create hello.txt',
                        'Create hello.txt with the content hello',
                        'How do I create hello.txt on my Desktop with the content hello?',
                        "Do not create hello.txt on my Desktop with the content hello"):
            with self.subTest(request=request):
                self.assertFalse(ollama.pc_test_requested(request))

    def test_pc_connection_is_blocked_after_one_off_marker(self):
        runtime = self.pc_root.parents[2]
        (runtime / 'pc_mcp_token').write_text('synthetic-token', encoding='utf-8')
        (self.pc_root / 'voice_device.json').write_text(
            json.dumps({'name': ollama.PC_DEVICE_NAME}), encoding='utf-8')
        connection = ollama.pc_mcp_connection(self.pc_root)
        self.assertEqual(connection['url'], ollama.PC_MCP_URL)
        self.assertEqual(connection['headers']['Authorization'], 'Bearer synthetic-token')
        self.assertTrue(ollama.mark_pc_test_attempted(self.pc_root))
        self.assertIsNone(ollama.pc_mcp_connection(self.pc_root))

    def test_pc_device_gate_requires_exact_bedroom_workspace_and_identity(self):
        with tempfile.TemporaryDirectory() as directory:
            runtime = Path(directory) / 'runtime'
            app = runtime / 'device_agents' / ollama.PC_DEVICE_KEY / 'app'
            app.mkdir(parents=True)
            (app / 'voice_device.json').write_text(
                json.dumps({'name': ollama.PC_DEVICE_NAME}), encoding='utf-8')
            self.assertTrue(ollama.pc_device_enabled(app))
            other = runtime / 'device_agents' / 'another-speaker' / 'app'
            other.mkdir(parents=True)
            (other / 'voice_device.json').write_text(
                json.dumps({'name': ollama.PC_DEVICE_NAME}), encoding='utf-8')
            self.assertFalse(ollama.pc_device_enabled(other))
            (app / 'voice_device.json').write_text(
                json.dumps({'name': 'Another speaker'}), encoding='utf-8')
            self.assertFalse(ollama.pc_device_enabled(app))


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
