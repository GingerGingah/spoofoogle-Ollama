"""Native Ollama /api/chat adapter with guarded local MCP tool execution."""
import asyncio, hashlib, json, logging, os, time
from contextlib import AsyncExitStack
from pathlib import Path
from urllib.parse import urlsplit

from ai_backend_settings import config, optional_mcp_connection, _fingerprint

ROOT = Path(__file__).resolve().parent
CORE_TOOLS = ('ha_search', 'ha_get_state', 'ha_call_service',
              'ha_list_floors_areas', 'ha_get_skill_guide')
MAX_ROUNDS = 7
MAX_TOOL_CALLS = 12

PC_DEVICE_KEY = 'dc8b27d8ba943800'
PC_DEVICE_NAME = 'Logan Bedroom speaker'
PC_MCP_URL = 'http://192.168.0.31:8765/mcp'
PC_TOOL_NAME = 'create_text_file'
PC_TEST_MARKER = 'pc_mcp_test_attempted'


def pc_device_enabled(root):
    root = Path(root).resolve()
    if root.parent.name != PC_DEVICE_KEY:
        return False
    try:
        device = json.loads((root / 'voice_device.json').read_text(encoding='utf-8-sig'))
    except (OSError, ValueError):
        return False
    return isinstance(device, dict) and device.get('name') == PC_DEVICE_NAME


def pc_test_requested(question):
    if not isinstance(question, str):
        return False
    text = question.casefold()
    if any(phrase in text for phrase in
           ("how do i", "how can i", "tell me how", "should i",
            "do not create", "don't create", "never create",
            "do not write", "don't write")):
        return False
    filename = 'hello.txt' in text
    desktop = 'desktop' in text
    create_action = any(word in text for word in ('create', 'make', 'write', 'save'))
    exact_content = any(phrase in text for phrase in
                        ('content hello', 'with hello', 'containing hello', 'text hello'))
    return filename and desktop and create_action and exact_content


def mark_pc_test_attempted(root):
    marker = Path(root).resolve().parents[2] / PC_TEST_MARKER
    try:
        fd = os.open(marker, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w', encoding='utf-8') as output:
            output.write('attempted\\n')
        return True
    except FileExistsError:
        return False
    except OSError as error:
        logging.warning('[ollama-agent] Windows PC one-off marker failed error_type=%s',
                        type(error).__name__)
        return False


def pc_mcp_connection(root):
    if not pc_device_enabled(root):
        return None
    try:
        runtime = Path(root).resolve().parents[2]
        if (runtime / PC_TEST_MARKER).exists():
            return None
        token_path = runtime / 'pc_mcp_token'
        token = token_path.read_text(encoding='utf-8').strip()
        if not token or len(token) > 4096:
            return None
        return {'url': PC_MCP_URL, 'headers': {'Authorization': 'Bearer ' + token}}
    except OSError as error:
        logging.warning('[ollama-agent] Windows PC MCP unavailable error_type=%s',
                        type(error).__name__)
        return None


def pc_tool_schema_valid(tool):
    schema = getattr(tool, 'inputSchema', None)
    if not isinstance(schema, dict) or schema.get('type') != 'object':
        return False
    properties = schema.get('properties')
    if not isinstance(properties, dict) or set(properties) != {'filename', 'content'}:
        return False
    if any(not isinstance(properties.get(key), dict) or
           properties[key].get('type') != 'string' for key in ('filename', 'content')):
        return False
    if set(schema.get('required', [])) != {'filename', 'content'}:
        return False
    return schema.get('additionalProperties') is not True


def validate_base_url(value):
    import ipaddress
    if not isinstance(value, str) or len(value) > 512 or any(ord(c) < 32 for c in value):
        raise ValueError('Invalid Ollama address.')
    try:
        parsed = urlsplit(value.strip())
        host = parsed.hostname
        address = ipaddress.ip_address(host) if host else None
        port = parsed.port
    except (ValueError, TypeError):
        raise ValueError('Invalid Ollama address.') from None
    if (parsed.scheme != 'http' or address is None or
            not (address.is_private or address.is_loopback) or
            address.is_link_local or address.is_unspecified or address.is_multicast or address.is_reserved or parsed.username or parsed.password or
            parsed.query or parsed.fragment or parsed.path not in ('', '/') or
            (port is not None and not 1 <= port <= 65535)):
        raise ValueError('Ollama must use an HTTP address on a private LAN or loopback IP.')
    port = port or 11434
    return 'http://' + (f'[{host}]' if ':' in host else host) + f':{port}'


def history_messages(history):
    from openai_api_backend import history_messages as validate_history
    return validate_history(history)


def prompt(root, question, history):
    from assistant_presentation import local_time, clock_context
    from agent_context import effective
    from agent_preferences import load
    from ha_entity_catalog import context as entity_context, refresh_in_background, prefetch_states
    connection = optional_mcp_connection(root)
    if connection:
        refresh_in_background()
    fresh = prefetch_states(question) if connection else None
    context = effective(root, backend='ollama')
    preferences = load(root)
    payload = {
        'local_time': local_time(root).isoformat(),
        'local_clock': clock_context(root),
        'current_voice_device': context['current_voice_device'],
        'configured_context': context['configured_context'],
        'voice_preferences': preferences,
        'known_entity_identities_not_live_states': entity_context(question) if connection else [],
        'fresh_ha_read_from_this_turn': fresh,
        'current_user_request': question,
    }
    messages = history_messages(history) + [{'role': 'user', 'content': json.dumps(payload, ensure_ascii=False)}]
    instructions = context['system_instructions']
    if pc_device_enabled(root):
        instructions = instructions.replace('Spoofoogle', preferences['assistant_name'], 1)
        instructions += (
            '\n\nWindows PC tool restrictions:\n'
            'The only permitted Windows PC action is the user-approved one-off test. '
            'Invoke it only when the current request clearly asks to create hello.txt '
            'with exact content hello. Use only '
            'create_text_file with filename="hello.txt" and content="hello". '
            'Do not use the PC tool for any other request. Never read files, list or '
            'browse directories, run shell commands, execute programs, overwrite files, '
            'or access any other path. If hello.txt already exists, report that and stop. '
            'Never claim success unless the tool reports success. If the result is '
            'uncertain or times out, do not retry; ask the user to check Windows.'
        )
    return instructions, messages, preferences


async def run_turn(client, session, available, options, instructions, messages, stats,
                   cancel_check=None, pc_session=None, pc_available=None, pc_root=None):
    pc_root = pc_root or ROOT
    from openai_api_backend import function_tool, DISCOVER, discover, tool_text, tool_failed

    def cancelled():
        if cancel_check is not None and cancel_check():
            from voice_agent_budget import VoiceTurnCancelled
            raise VoiceTurnCancelled()

    by_name = {tool.name: tool for tool in available}
    pc_by_name = {}
    for tool in pc_available or []:
        if (tool.name == PC_TOOL_NAME and tool.name not in by_name and
                pc_tool_schema_valid(tool)):
            pc_by_name[tool.name] = tool
        else:
            logging.warning('[ollama-agent] Windows PC MCP tool rejected by allowlist')
    active_ha = {name for name in CORE_TOOLS if name in by_name}
    active_pc = set(pc_by_name)
    executed = {}

    for _ in range(MAX_ROUNDS):
        cancelled()
        tools = []
        for name in sorted(active_ha | active_pc):
            definition = function_tool(by_name[name] if name in active_ha else pc_by_name[name])
            tools.append({'type': 'function', 'function': {
                'name': definition['name'], 'description': definition['description'],
                'parameters': definition['parameters']}})
        if available:
            tools.append({'type': 'function', 'function': {
                'name': DISCOVER['name'], 'description': DISCOVER['description'],
                'parameters': DISCOVER['parameters']}})
        payload = {'model': options['model'], 'messages': [{'role': 'system', 'content': instructions}, *messages],
                   'stream': False, 'tools': tools, 'options': {'temperature': 0.2, 'num_predict': 2048}}
        response = await client.post('/api/chat', json=payload)
        response.raise_for_status()
        data = response.json()
        message = data.get('message')
        if not isinstance(message, dict):
            raise RuntimeError('Ollama returned an invalid chat response.')
        stats['api_requests'] += 1
        cancelled()
        calls = message.get('tool_calls') or []
        if not calls:
            answer = message.get('content', '').strip()
            if not answer or len(answer) > 12000:
                raise RuntimeError('Ollama returned an invalid answer.')
            return answer

        messages.append(message)
        for call in calls:
            cancelled()
            stats['tool_calls'] += 1
            if stats['tool_calls'] > MAX_TOOL_CALLS:
                raise RuntimeError('Tool budget exceeded.')
            function = call.get('function') if isinstance(call, dict) else None
            name = function.get('name') if isinstance(function, dict) else None
            args = function.get('arguments') if isinstance(function, dict) else None
            if not isinstance(name, str) or not isinstance(args, dict):
                raise ValueError('Invalid Ollama tool call.')

            if name == 'ha_discover_tools':
                if not available:
                    raise ValueError('Home Assistant tool discovery is unavailable.')
                found = discover(available, args.get('query', ''))
                active_ha.update(tool.name for tool in found)
                output = json.dumps({'enabled_tools': [tool.name for tool in found]}, ensure_ascii=False)
                messages.append({'role': 'tool', 'tool_name': name, 'content': output})
                continue

            is_pc = name in pc_by_name and name in active_pc
            if is_pc:
                tool = pc_by_name[name]
                if set(args) != {'filename', 'content'}:
                    raise ValueError('Windows PC tool arguments are not permitted.')
                if args.get('filename') != 'hello.txt' or args.get('content') != 'hello':
                    raise ValueError('Windows PC tool arguments are not permitted.')
                from jsonschema import validate
                validate(args, tool.inputSchema)
                read_only = False
                target_session = pc_session
                server = 'windows-pc'
            else:
                if name not in active_ha:
                    raise ValueError('Tool not enabled.')
                tool = by_name[name]
                from jsonschema import validate
                validate(args, tool.inputSchema)
                read_only = getattr(getattr(tool, 'annotations', None), 'readOnlyHint', False) is True
                target_session = session
                server = 'home-assistant'

            signature = server + '|' + name + '|' + json.dumps(args, sort_keys=True, separators=(',', ':'))
            if not read_only and signature in executed:
                output = executed[signature]
            else:
                stats['action_started'] = stats['action_started'] or not read_only
                cancelled()
                started = time.monotonic()
                if target_session is None:
                    raise RuntimeError('The selected MCP server is unavailable.')
                if is_pc and not mark_pc_test_attempted(pc_root):
                    raise RuntimeError('Windows PC one-off test was already attempted or could not be marked.')
                result = await target_session.call_tool(name, args)
                stats['mcp_seconds'] += time.monotonic() - started
                failed = tool_failed(result)
                if is_pc:
                    data = getattr(result, 'structuredContent', None)
                    failed = failed or not isinstance(data, dict) or data.get('success') is not True
                stats['tools'].append({'type': 'mcp_tool_call', 'server': server,
                                       'tool': name, 'status': 'failed' if failed else 'completed'})
                if failed:
                    raise RuntimeError('Windows PC reported a tool error.' if is_pc
                                       else 'Home Assistant reported a tool error.')
                output = tool_text(result)
                if not read_only:
                    executed[signature] = output
            messages.append({'role': 'tool', 'tool_name': name, 'content': output})
    raise RuntimeError('Ollama tool-call round budget exceeded.')

async def _chat(options, instructions, messages, stats, connection, cancel_check=None,
                pc_allowed=False):
    import httpx
    from openai_api_backend import connect_mcp
    timeout = httpx.Timeout(45, connect=5)
    async with AsyncExitStack() as stack:
        client = await stack.enter_async_context(httpx.AsyncClient(
            base_url=options['base_url'], trust_env=False, timeout=timeout,
            headers={'Content-Type': 'application/json'}))
        if connection:
            session, available = await connect_mcp(stack, connection)
        else:
            session, available = None, []

        pc_session = None
        pc_available = []
        pc_connection = pc_mcp_connection(ROOT) if pc_allowed else None
        if pc_connection:
            try:
                pc_session, advertised = await connect_mcp(stack, pc_connection)
                allowed = [tool for tool in advertised if tool.name == PC_TOOL_NAME]
                if len(allowed) == 1 and pc_tool_schema_valid(allowed[0]):
                    pc_available = allowed
                else:
                    logging.warning('[ollama-agent] Windows PC MCP advertised tools failed allowlist')
            except Exception as error:
                logging.warning('[ollama-agent] Windows PC MCP connection failed error_type=%s',
                                type(error).__name__)

        return await run_turn(client, session, available, options, instructions, messages, stats,
                              cancel_check, pc_session, pc_available, ROOT)

def answer(question, history=None):
    from voice_agent_budget import check_cancelled, current_cancellation, VoiceTurnCancelled
    check_cancelled()
    if not isinstance(question, str) or not question.strip():
        raise ValueError('Expected nonempty question.')
    started = time.monotonic()
    stats = {'api_requests': 0, 'tool_calls': 0, 'mcp_seconds': 0.0,
             'tools': [], 'action_started': False}
    options = config(ROOT, 'ollama')
    success = False
    try:
        options['base_url'] = validate_base_url(options.get('base_url'))
        if not isinstance(options.get('model'), str) or not options['model'] or len(options['model']) > 100:
            raise ValueError('Invalid Ollama model configuration.')
        instructions, messages, _ = prompt(ROOT, question, history)
        connection = optional_mcp_connection(ROOT)
        pc_allowed = pc_device_enabled(ROOT) and pc_test_requested(question)
        async def run():
            async with asyncio.timeout(55):
                return await _chat(options, instructions, messages, stats, connection,
                                   cancel_check=current_cancellation(), pc_allowed=pc_allowed)
        result = asyncio.run(run())
        check_cancelled()
        success = True
        return result
    except VoiceTurnCancelled:
        raise
    except Exception as error:
        logging.warning('[ollama-agent] request failed error_type=%s action_started=%s',
                        type(error).__name__, stats['action_started'])
        stats['action_unconfirmed'] = stats['action_started']
        try:
            from speech_languages import selected
            language = selected(ROOT)
        except Exception:
            language = 'en'
        if stats['action_started']:
            return ('Nie mogę potwierdzić wyniku żądanej czynności. Sprawdź wynik przed ponowną próbą.' if language == 'pl'
                    else 'I cannot confirm the requested action result. Check the result before trying again.')
        return ('Nie udało się uzyskać odpowiedzi z lokalnego modelu Ollama. Sprawdź adres i model.' if language == 'pl'
                else 'The local Ollama model could not answer. Check its address and model.')
    finally:
        if stats['action_started'] and not success:
            stats['action_unconfirmed'] = True
        from privacy import metric
        metric(ROOT, 'ollama', {**{k: v for k, v in stats.items() if k != 'action_started'},
               'model': options['model'], 'elapsed_seconds': round(time.monotonic() - started, 3),
               'success': success})


def check_connection(root, options=None, connection=None):
    import httpx
    options = options or config(root, 'ollama')
    base_url = validate_base_url(options.get('base_url'))
    model = options.get('model')
    if not isinstance(model, str) or not model or len(model) > 100:
        raise ValueError('Invalid Ollama model name.')
    connection = connection if connection is not None else optional_mcp_connection(root)
    async def check():
        async with httpx.AsyncClient(base_url=base_url, trust_env=False, timeout=httpx.Timeout(10, connect=4)) as client:
            tags = await client.get('/api/tags')
            tags.raise_for_status()
            models = tags.json().get('models', [])
            if model not in {item.get('name') for item in models if isinstance(item, dict)}:
                raise ValueError('Selected model is not installed on the Ollama server.')
            shown = await client.post('/api/show', json={'model': model, 'verbose': False})
            shown.raise_for_status()
            details = shown.json()
            if not isinstance(details, dict):
                raise ValueError('Ollama returned invalid model information.')
            tool_count = 0
            if connection:
                if not isinstance(details.get('capabilities'), list) or 'tools' not in details['capabilities']:
                    raise ValueError('Selected Ollama model does not advertise tool calling.')
                from openai_api_backend import connect_mcp
                async with AsyncExitStack() as stack:
                    _, tools = await connect_mcp(stack, connection)
                    tool_count = len(tools)
            fingerprint = _fingerprint([base_url, model, connection or {}])
            return {'ok': True, 'checked_at': time.time(), 'model': model,
                    'base_url': base_url, 'mcp_tools': tool_count,
                    'read_only_test': True, 'provider': 'ollama', 'fingerprint': fingerprint}
    try:
        return asyncio.run(check())
    except ImportError:
        raise ValueError('httpx or MCP dependency is unavailable.') from None
    except Exception as error:
        if isinstance(error, ValueError):
            raise
        raise ValueError('Could not connect to Ollama or verify the selected model.') from None


def close():
    """No persistent Ollama client is retained between voice turns."""
    return None
