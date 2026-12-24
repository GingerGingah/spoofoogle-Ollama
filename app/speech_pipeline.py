"""Route recognized speech to local commands, Home Assistant and the selected AI backend.

Does not change ARP, DNS, TLS or device configuration.
"""
import json
from pathlib import Path
from functools import lru_cache
from speech_system_messages import message as system_message

ROOT = Path(__file__).parent


def recognition_language(root):
    from speech_preferences import load
    code=load(root)['whisper_language']
    return 'en' if code=='auto' else code


def retry_policy(language):
    return _retry_policies().get(language,_retry_policies()['en'])


@lru_cache(maxsize=1)
def _retry_policies():
    value=json.loads((Path(__file__).parent/'assets/speech_messages/retry.json').read_text(encoding='utf-8-sig'))
    fields={'home_stems','general_prefixes','math_prefixes','math_operators','zero','control_verbs','connectors','politeness'}
    if value.get('schema')!=1 or not isinstance(value.get('languages'),dict) or 'en' not in value['languages']:raise ValueError('Invalid speech retry catalog')
    for policy in value['languages'].values():
        if set(policy)!=fields or any(not isinstance(rows,list) or any(not isinstance(word,str) or not word.strip() or len(word)>80 for word in rows) for rows in policy.values()):raise ValueError('Invalid speech retry vocabulary')
    return value['languages']


def confident_general_question(question,language='pl'):
    """Only explicit general questions may skip retry, after HA no-match."""
    import re
    from conversation_end import normalize
    from local_command_catalog import catalog
    policy=retry_policy(language);words=normalize(question).split()
    if any(word.startswith(tuple(normalize(stem) for stem in policy['home_stems'])) for word in words):return False
    text=' '.join(words)
    def alternatives(values):return '(?:'+'|'.join(re.escape(normalize(word)) for word in values)+')'
    number=alternatives([*policy['zero'],*catalog(language)['numbers']])+r'|[0-9]+'
    if re.fullmatch(alternatives(policy['math_prefixes'])+' ('+number+') '+alternatives(policy['math_operators'])+' ('+number+')',text):return True
    return len(words)>=4 and any(text.startswith(normalize(prefix)+' ') for prefix in policy['general_prefixes'])


def short_unresolved_action(question,language='pl'):
    from conversation_end import normalize
    words=normalize(question).split();policy=retry_policy(language)
    if not words or len(words)>6 or any(word in {normalize(item) for item in policy['connectors']} for word in words):return False
    for polite in policy['politeness']:
        prefix=normalize(polite).split()
        if words[:len(prefix)]==prefix:words=words[len(prefix):];break
    return bool(words) and any(words[:len(normalize(verb).split())]==normalize(verb).split() for verb in policy['control_verbs'])


def answer(question, history=None, retry_transcription=None):
    from ha_catalog_sync import handle as handle_sync
    sync_response=handle_sync(question,ROOT)
    if sync_response is not None:return sync_response
    from local_music import handle as handle_music
    music_response=handle_music(question,ROOT)
    if music_response is not None:return music_response
    from mini_timers import handle as handle_timer
    timer_response=handle_timer(question,root=ROOT)
    if timer_response is not None:return timer_response
    from ha_local_assist import handle
    outcome={}
    kwargs={'outcome':outcome}
    local_response = handle(question, history=history, root=ROOT, **kwargs)
    if local_response is not None:
        return local_response
    # Only an explicit no-match with no successful/failed actions permits retry.
    # Disabled/unavailable HA and ambiguous dispatch failures never enter here.
    if (retry_transcription is not None and outcome.get('route')=='fallback'
            and not confident_general_question(question,recognition_language(ROOT))):
        candidate=retry_transcription()
        if isinstance(candidate,str) and candidate.strip():
            candidate=candidate.strip()
            from local_voice_commands import matches
            if matches(ROOT,'conversation_end',candidate):return ''
            if candidate!=question:
                question=candidate
                sync_response=handle_sync(question,ROOT)
                if sync_response is not None:return sync_response
                timer_response=handle_timer(question,root=ROOT)
                if timer_response is not None:return timer_response
                local_response=handle(question,history=history,root=ROOT)
                if local_response is not None:return local_response
    if outcome.get('route')=='fallback' and short_unresolved_action(question,recognition_language(ROOT)):
        return system_message(ROOT,'command_unrecognized')
    path=ROOT/'assistant_backend.json'
    backend=json.loads(path.read_text(encoding='utf-8-sig')).get('backend','deepseek') if path.exists() else 'deepseek'
    if backend=='openai':
        from openai_api_backend import answer as api_answer
        return api_answer(question,history=history)
    if backend=='codex':
        from codex_backend import answer as codex_answer
        return codex_answer(question,history=history)
    if backend=='ollama':
        from ollama_backend import answer as ollama_answer
        return ollama_answer(question,history=history)
    if backend!='deepseek':
        raise ValueError('Unknown assistant backend')
    return _deepseek_answer(question,history=history)


def _deepseek_answer(question,history=None):
    from openai_api_backend import answer as api_answer,history_messages
    history_messages(history)
    return api_answer(question,history=history,backend='deepseek')


if __name__ == '__main__':
    raise SystemExit('This is an internal voice-routing module. Start Spoofoogle through its dashboard and managed services.')
