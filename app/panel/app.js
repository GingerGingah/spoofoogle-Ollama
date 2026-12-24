const {t:uiT,H:uiH,T:uiText}=window.SpoofoogleI18n;
const $=s=>document.querySelector(s);
const icons={setup:window.SpoofoogleI18n.htmlString('<path d="M9 5h11M9 12h11M9 19h11M3 5l1 1 2-2M3 12l1 1 2-2M3 19l1 1 2-2"/>'),grid:window.SpoofoogleI18n.htmlString('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),speaker:window.SpoofoogleI18n.htmlString('<rect x="6" y="2" width="12" height="20" rx="4"/><circle cx="12" cy="14" r="3.5"/><path d="M11 6h2"/>'),spark:window.SpoofoogleI18n.htmlString('<path d="m12 3 2.7 6.3L21 12l-6.3 2.7L12 21l-2.7-6.3L3 12l6.3-2.7L12 3Z"/><path d="m20 2 .6 1.4L22 4l-1.4.6L20 6l-.6-1.4L18 4l1.4-.6L20 2Z"/>'),chart:window.SpoofoogleI18n.htmlString('<path d="M4 3v17h17M8 15V9m5 6V5m5 10v-4"/>'),settings:window.SpoofoogleI18n.htmlString('<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="16" cy="17" r="3"/>'),shield:window.SpoofoogleI18n.htmlString('<path d="M12 2 4 5v6c0 5 8 10 8 10s8-5 8-10V5l-8-3Z"/><path d="m8 11 3 3 5-6"/>'),logout:window.SpoofoogleI18n.htmlString('<path d="M9 4H4v16h5m5-12 4 4-4 4m-6-4h10"/>'),refresh:window.SpoofoogleI18n.htmlString('<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 6a8 8 0 0 1 13 4M18 18A8 8 0 0 1 5 14"/>'),clock:window.SpoofoogleI18n.htmlString('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),bolt:window.SpoofoogleI18n.htmlString('<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>'),mic:window.SpoofoogleI18n.htmlString('<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>'),memory:window.SpoofoogleI18n.htmlString('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4m-6 12v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/>'),scan:window.SpoofoogleI18n.htmlString('<path d="M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M3 12h18"/>'),wave:window.SpoofoogleI18n.htmlString('<path d="M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4"/>'),info:window.SpoofoogleI18n.htmlString('<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>'),check:window.SpoofoogleI18n.htmlString('<path d="m5 12 4 4L19 6"/>')};
const icon=n=>uiH`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[n]||icons.info}</svg>`;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sec=v=>typeof v==='number'?v.toLocaleString(window.SpoofoogleI18n.locale,{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const date=v=>v?new Date(v*1000).toLocaleTimeString(window.SpoofoogleI18n.locale,{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—';
const gib=v=>typeof v==='number'?(v/1073741824).toLocaleString(window.SpoofoogleI18n.locale,{maximumFractionDigits:2}):'—';
const pages={timers:'Timery',overview:'Przegląd',devices:'Głośniki',ai:'Asystent AI',diagnostics:'Diagnostyka',settings:'Ustawienia',updates:'Aktualizacje',setup:'Konfiguracja początkowa',speech:'Mowa i pokoje'};
let areaState=null,areasLoading=false,previewBusy=false,previewUrl=null;const dirtyForms=new Set();
const speakerStorage={get(){try{return localStorage.getItem('mini.speaker');}catch{return null;}},set(value){try{localStorage.setItem('mini.speaker',value);}catch{}}};
let selectedSpeaker=speakerStorage.get()||'all';
let deviceBusy=null,savingSettings=false,stateEpoch=0;
let state=null,page='overview',dirty=false,busy=false,scanBusy=false,toastTimer;

function hydrateIcons(){document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));}

function toast(text){$('#toast').textContent=uiT(text);$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),4500);}

async function api(path,data){const options={credentials:'same-origin',signal:AbortSignal.timeout(path.startsWith('/api/speakers/room')||path.startsWith('/api/ai')||path.startsWith('/api/mcp')?45000:20000)};if(data!==undefined){if(['/api/settings','/api/timers'].includes(path)&&!Object.hasOwn(data,'speaker_id'))data={...data,speaker_id:selectedSpeaker};options.method='POST';options.headers={'Content-Type':'application/json','X-Mini-Panel':'1'};options.body=JSON.stringify(data);}const response=await fetch(path,options);let body;try{body=await response.json();}catch{throw Error(uiT('Serwer nie zwrócił poprawnej odpowiedzi.'));}if(response.status===401&&path!='/api/login'){showLogin();throw Error(uiT('Sesja wygasła. Zaloguj się ponownie.'));}if(!response.ok){const error=Error(uiT(body.error)||uiT('Nie udało się wykonać operacji.'));error.status=response.status;error.code=body.code||body.error_code||null;throw error;}return body;}

function showLogin(){if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}areaState=null;tlsBundleDraft=null;tlsBundleName='';setupGoogleChoices.clear();dirtyForms.clear();dirty=false;state=null;$('#main').innerHTML='';$('#app').hidden=true;$('#login').hidden=false;$('#password').value='';}

function title(heading,description,action=''){return uiH`<section class="page-title"><div><h1>${heading}</h1><p>${description}</p></div>${action}</section>`;}

function tag(text,kind='neutral'){return uiH`<span class="tag ${kind}">${esc(uiT(text))}</span>`;}

function stat(label,value,unit,note,symbol){return uiH`<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon(symbol)}</span></div><div class="stat-value">${value}<small>${unit}</small></div><div class="stat-bottom">${note}</div></article>`;}

function eventLabel(t){return ({voice_cancelled:uiT('Pytanie przerwane'),speaker_suppressed:uiT('Przegrany głośnik · sesja zakończona bez odpowiedzi')+(t.arbitration_winner?uiT(' · wybrano ')+(state?.speakers?.find(s=>s.speaker_id===t.arbitration_winner)?.name||t.arbitration_winner):''),speaker_echo:uiT('Podsłuchana odpowiedź głośnika · pominięta'),conversation_end:uiT('Koniec rozmowy · STOP / KONIEC'),silence:uiT('Cisza · nasłuch zakończony'),stt_rejected:uiT('Odrzucone rozpoznanie'),stt_uncertain:uiT('Prośba o powtórzenie'),empty_recognition:uiT('Brak rozpoznanego tekstu')})[t.event]||(t.continuation?uiT('Kontynuacja'):uiT('Pytanie głosowe'));}

function missingTranscript(t){
 if(t.event==='speaker_suppressed')return uiT('Głośnik wyciszony przed transkrypcją');
 if(t.event==='silence')return uiT('Nie wykryto mowy');
 if(t.event==='empty_recognition')return uiT('Nie rozpoznano tekstu');
 return ({expired:uiT('Transkrypcja wygasła'),retention_elapsed:uiT('Brak tekstu — minął okres przechowywania'),removed:uiT('Transkrypcja została usunięta'),disabled:uiT('Zapis transkrypcji jest wyłączony')})[t.transcript_status]||uiT('Brak zapisanej transkrypcji');
}

function retentionField(s){
 const minutes=s.transcript_retention_minutes||360;
 const choices=[[60,uiT('1 godzina')],[360,uiT('6 godzin')],[1440,uiT('24 godziny')],[4320,uiT('3 dni')],[10080,uiT('7 dni')],[43200,uiT('30 dni')]];
 if(!choices.some(([v])=>v===minutes))choices.push([minutes,minutes+' min']);
 return uiH`<div class="field"><label for="transcript-retention">Czas przechowywania transkrypcji</label><select id="transcript-retention" name="transcript_retention_minutes">${choices.sort((a,b)=>a[0]-b[0]).map(([v,label])=>uiH`<option value="${v}" ${v===minutes?'selected':''}>${label}</option>`).join('')}</select><small>Tekst jest automatycznie usuwany po tym czasie. Czyszczenie plików co 10 minut; wygasły tekst znika z panelu od razu. Limit bezpieczeństwa: 2000 wpisów i 8 MiB na głośnik.</small></div>`;
}

function apiIssue(code){
 const issues={
  insufficient_balance:{label:uiT('Brak środków API'),message:uiT('Doładuj konto u dostawcy API.'),kind:'amber'},
  spend_limit:{label:uiT('Limit wydatków'),message:uiT('Osiągnięto limit wydatków API. Sprawdź limity rozliczeń.'),kind:'amber'},
  billing_quota:{label:uiT('Środki / limit API'),message:uiT('Brak środków lub wyczerpany limit rozliczeń API. Sprawdź saldo i limity.'),kind:'amber'},
  rate_limited:{label:uiT('Limit zapytań'),message:uiT('Chwilowy limit liczby zapytań. Spróbuj ponownie później.'),kind:'amber'},
  authentication:{label:uiT('Klucz odrzucony'),message:uiT('Dostawca API odrzucił klucz. Sprawdź ustawienia AI.'),kind:'amber'},
  model_unavailable:{label:uiT('Model niedostępny'),message:uiT('Wybrany model nie jest dostępny dla tego klucza API.'),kind:'amber'},
  timeout:{label:uiT('Przekroczony czas'),message:uiT('API lub Home Assistant nie odpowiedział na czas.'),kind:'red'},
  api_unavailable:{label:uiT('API niedostępne'),message:uiT('Dostawca API jest chwilowo niedostępny.'),kind:'red'},
  action_unconfirmed:{label:uiT('Brak potwierdzenia HA'),message:uiT('Sprawdź stan urządzenia w HA przed ponowieniem polecenia.'),kind:'red'}
 };
 return issues[code]||{label:uiT('Błąd API'),message:code?uiT('Nie udało się uzyskać odpowiedzi API lub HA.'):uiT('Nie zapisano kodu wcześniejszego błędu API.'),kind:'red'};
}

function recentTable(turns,extended=false){if(!turns.length)return window.SpoofoogleI18n.htmlString('<div class="empty">Jeszcze nie ma wydarzeń głosowych.</div>');return uiH`<div class="table-wrap"><table class="activity-table"><thead><tr><th>Wydarzenie i transkrypcja</th><th>Obsługa</th><th>Whisper</th><th>Głos TTS</th>${extended?window.SpoofoogleI18n.htmlString('<th>Nasłuch</th>'):''}<th>Po nasłuchu</th><th>Wynik</th></tr></thead><tbody>${turns.slice().reverse().map(t=>{const local=t.route==='local_event'||t.route==='end',failed=t.error_type||t.ha_error||t.ai_error,issue=t.ai_error&&['openai','deepseek'].includes(t.ai_backend)?apiIssue(t.ai_action_unconfirmed?'action_unconfirmed':t.ai_error_code):null;return uiH`<tr><td><div class="turn-label"><span class="little-icon">${icon(t.continuation?'wave':'mic')}</span><div>${esc(eventLabel(t))}<br><span class="subtle-label">${date(t.timestamp)} · #${esc(t.stream)}${t.device_name?' · '+esc(t.device_name):''}</span>${t.transcription_attempts?.length?t.transcription_attempts.map(a=>uiH`<p class="event-transcript"><span class="subtle-label">Przebieg ${a.pass} · beam ${a.pass===1?1:5}${a.accepted?'':uiT(' · odrzucony')}</span><br>„${esc(a.text)}”</p>`).join(''):t.transcript?uiH`<p class="event-transcript">„${esc(t.transcript)}”</p>`:uiH`<p class="subtle-label">${esc(missingTranscript(t))}</p>`}</div></div></td><td>${tag(local?uiT('Lokalnie'):t.route==='local'?uiT('Lokalne HA'):t.route==='ai'?(t.ai_backend==='deepseek'?'DeepSeek API':t.ai_backend==='openai'?'OpenAI API':'Codex'):uiT('Nieustalona'),local||t.route==='local'?'green':'neutral')}</td><td class="numeric">${sec(t.stt)} s${t.stt_retry_used?uiH`<br><span class="subtle-label">w tym ponownie ${sec(t.stt_retry)} s</span>`:''}</td><td class="numeric">${sec(t.tts)} s</td>${extended?uiH`<td class="numeric">${sec(t.capture)} s</td>`:''}<td class="numeric">${sec(t.processing)} s</td><td>${tag(issue?issue.label:failed?uiT('Sprawdź'):t.event==='stt_uncertain'?uiT('Poproszono o powtórzenie'):local?uiT('Zakończono'):t.delivery==='submitted'?uiT('Wysłano'):uiT('Sprawdź'),issue?issue.kind:failed?'red':local||t.delivery==='submitted'?'green':'amber')}${issue?uiH`<small class="activity-api-error">${esc(issue.message)}</small>`:''}</td></tr>`;}).join('')}</tbody></table></div>`;}

function chart(turns){
 const list=turns.filter(t=>t.delivery==='submitted'&&!t.error_type).slice(-6);
 if(!list.length)return window.SpoofoogleI18n.htmlString('<div class="empty">Wykres pojawi się po pierwszej odpowiedzi głosowej.</div>');
 const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
 const stages=[['capture',uiT('Nasłuch'),'#c4d9bf'],['stt','Whisper','#75ac87'],['dispatch','HA / AI','#83b9d5'],['tts','TTS','#b3a7d7'],['submission',uiT('Wysyłanie'),'#e6b66b'],['other',uiT('Pozostałe'),'#92a29c']];
 const data=list.map(t=>{
  const known=valid(t.capture),processing=valid(t.processing)?t.processing:0;
  const values=Object.fromEntries(stages.map(([key])=>[key,valid(t[key])?t[key]:0]));
  values.other=Math.max(0,processing-values.stt-values.dispatch-values.tts-values.submission);
  return {t,known,values,total:processing+(known?t.capture:0)};
 });
 const max=Math.max(...data.map(row=>row.total),1);
 return uiH`<div class="chart-area">${data.map(({t,known,values,total})=>uiH`<div class="chart-row"><span>${date(t.timestamp)}</span><div class="chart-track" aria-label="${known?uiT('Nasłuch i przetwarzanie'):uiT('Czas po nasłuchu; brak pomiaru nasłuchu')}">${stages.filter(([key])=>values[key]>0).map(([key,label,color])=>uiH`<div class="chart-piece" data-width="${values[key]/max*100}" data-color="${color}" title="${label}: ${sec(values[key])} s${key==='capture'?uiT(' · od pierwszego audio do zakończenia nasłuchu; obejmuje wypowiedź i końcową ciszę'):''}"></div>`).join('')}</div><span class="chart-total" title="${known?uiT('Nasłuch i przetwarzanie do wysłania odpowiedzi'):uiT('Brak pomiaru nasłuchu — pokazano wyłącznie czas po nasłuchu')}">${known?'':'≥ '}${sec(total)} s</span></div>`).join('')}</div><div class="legend">${stages.map(([,name,color])=>uiH`<span><i data-color="${color}"></i>${name}</span>`).join('')}</div>${data.some(row=>!row.known)?window.SpoofoogleI18n.htmlString('<p class="chart-missing-note">≥ Brak pomiaru nasłuchu w tej próbie — pokazano tylko czas po nasłuchu.</p>'):''}`;
}

function overview(){const s=state.stats,d=state.settings.device,selected=state.selected_speaker,local=s.turns?Math.round(s.local/s.turns*100):null;return title(selected?selected.name:uiT('Twój dom. Własny głos.'),selected?uiT('Dane i odpowiedzi wybranego głośnika.'):uiT('Wszystkie głośniki i ich niezależne rozmowy.'))+uiH`<section class="stats-grid">${stat(uiT('Głośniki'),state.speakers.length,'',uiText`${s.active_speakers} aktywnych · sieć lokalna`,'speaker')}${stat(uiT('Średni czas obsługi'),sec(s.processing_average),'s',uiT('Po zakończeniu nasłuchu'),'clock')}${stat(uiT('Polecenia lokalne'),local===null?'—':local,'%',uiT('Dla bieżącego wyboru'),'bolt')}${stat(uiT('Pamięć procesu głosowego'),gib(s.voice_memory_bytes),'GiB',uiT('Gdy pomiar jest dostępny'),'memory')}</section><div class="overview-grid"><section class="card"><div class="card-heading"><div><h2>Jak szybko odpowiada?</h2><p>Ostatnie odpowiedzi dla bieżącego wyboru</p></div>${tag(uiT('Na żywo'),'green')}</div>${chart(state.turns)}</section><section class="card pipeline-card"><div class="card-heading"><div><h2>Tor głosowy</h2><p>${selected?uiT('Zapisane ustawienia tego głośnika'):uiT('Wspólne wartości domyślne · głośniki mogą mieć własne ustawienia')}</p></div>${icon('wave')}</div>${pipelineRows(selected).map(([i,name,sub])=>uiH`<div class="pipeline-step"><span class="step-icon">${icon(i)}</span><div class="step-text"><strong>${esc(name)}</strong><small>${esc(sub)}</small></div></div>`).join('')}</section></div><section class="card table-card"><div class="card-heading"><h2>Ostatnia aktywność</h2><a href="#diagnostics" class="text-button">Diagnostyka ↗</a></div>${recentTable(state.turns.slice(-5))}</section><section class="card form-card overview-speakers"><h2>Głośniki</h2>${state.speakers.map(item=>uiH`<div class="service-row"><div><strong>${esc(item.name)}</strong><small>${esc(item.room||item.model)} · ${esc(item.ip)}</small></div>${speakerStatusTag(item)}<button class="text-button" data-choose-speaker="${esc(item.speaker_id)}">Wybierz</button></div>`).join('')}</section>`;}

const setupGoogleChoices=new Map();let setupActionBusy=false,tlsBundleDraft=null,tlsBundleName='',tlsImportBusy=false,tlsPrepareBusy=false;

function speakerStatusTag(d){return tag(d.status_label,d.status_severity||(d.status==='active'?'green':d.status==='error'?'red':'amber'));}

function mcpConnectionNotice(){return uiH`<div class="info-banner" role="alert"><div><strong>Home Assistant nie jest połączony</strong><p>Logowanie do ChatGPT nie konfiguruje połączenia z Home Assistant.</p><p>HA jest opcjonalny: bez niego działają rozmowy i natywne timery. Do sterowania domem i pokoi podaj adres MCP w zakładce AI.</p><a href="#ai" data-mcp-open>Skonfiguruj połączenie z HA ↗</a></div></div>`;}
const setupStandaloneChoices=new Map();

function setupStandaloneDefault(device){
 const explicit=setupStandaloneChoices.get(device.speaker_id);if(explicit!==undefined)return explicit;
 if(page==='setup'&&state.onboarding?.ha_choice==='skip')return true;
 const local=(state.local_rooms?.rooms||[]).find(room=>room.id===state.local_rooms?.assignments?.[device.discovery_id]);
 const hasHaRoom=!!(device.ha_room||device.ha_area_id||local?.ha_area_id);
 const missingRooms=areaState!==null&&!areasLoading&&(!Array.isArray(areaState.areas)||areaState.areas.length===0);
 return device.standalone===true||device.setup?.mcp_configured===false||(!hasHaRoom&&(!!local||missingRooms));
}
const setupDiagnosticsBusy=new Set();
function speakerSetupCard(d){
 const setup=d.setup||{},req=setup.requirements||{},busy=!!setup.busy,standalone=setupStandaloneDefault(d),disabled=setupActionBusy?'disabled':'',startDisabled=setupActionBusy||setup.blocked_identity===true||(setup.mcp_configured===false&&!standalone)||['testing','starting','stopping','queued','restarting'].includes(d.status)?'disabled':'';
 if(d.driver==='primary')return window.SpoofoogleI18n.htmlString('<p class="muted">Przygotowanie wymaga wspólnego menedżera urządzeń.</p>');
 const allowed=setupGoogleChoices.get(d.speaker_id)??true,phase=setup.phase||'needs_preparation',needsDownload=!req.private_config||!req.public_config,tlsReady=req.tls??state.installation_setup?.tls?.ready??false;
 const failed=phase==='error',ready=phase==='ready',labels={scanning:uiT('Wykrywanie głośnika'),awaiting_restart:uiT('Potrzebne pobranie konfiguracji'),capturing:uiT('Zrestartuj głośnik'),awaiting_voice:uiT('Zadaj pytanie'),awaiting_reconnect:uiT('Przywróć połączenie głosowe'),awaiting_confirmation:uiT('Potwierdź odpowiedź')};
 const statusLabel=failed?uiT('Przygotowanie nieudane'):ready?uiT('Test zakończony'):labels[phase]||(busy?uiT('Przygotowanie w toku'):uiT('Gotowy do przygotowania'));
 const message=setup.message||uiT('Kreator przygotuje konfigurację tego urządzenia.');
 return uiH`<section class="speaker-setup setup-card-clean" aria-label="Przygotowanie ${esc(d.name)}">
 <div class="setup-status-line" role="status">${tag(statusLabel,failed?'red':ready?'green':'neutral')}</div>
 <p class="setup-guidance" data-setup-instruction>${esc(uiT(message))}</p>
 ${['capturing','awaiting_voice','awaiting_reconnect'].includes(phase)?uiH`<p class="setup-countdown">${uiT('Pozostało:')} <strong>${esc(setup.remaining_seconds??300)} s</strong></p>`:''}
 ${!busy&&!setup.actions?.bootstrap&&!setup.actions?.confirm?uiH`<div class="setup-options"><label class="setup-permission"><input type="checkbox" data-setup-standalone="${esc(d.speaker_id)}" ${standalone?'checked':''} ${d.status==='active'?'disabled':''}> Na razie bez Home Assistant — rozmowy i natywne timery</label>${needsDownload?uiH`<label class="setup-permission"><input type="checkbox" data-setup-google="${esc(d.speaker_id)}" ${allowed?'checked':''}> Pozwól jednorazowo pobrać brakującą konfigurację tego urządzenia z Google</label>`:''}</div><button class="button primary" data-setup-action="start" data-setup-speaker="${esc(d.speaker_id)}" ${startDisabled}>${setup.configuration_ready?uiT('Sprawdź przygotowanie głośnika'):uiT('Przygotuj głośnik')}</button>`:''}
 ${setup.actions?.bootstrap?uiH`<button class="button primary" data-setup-action="bootstrap" data-setup-speaker="${esc(d.speaker_id)}" ${disabled}>Rozpocznij pobranie i restart urządzenia</button>`:''}
 ${setup.actions?.confirm?uiH`<div class="save-row"><button class="button primary" data-setup-action="confirm" data-setup-speaker="${esc(d.speaker_id)}" ${disabled}>Słyszałem odpowiedź bez błędu</button><button class="button secondary" data-setup-action="reject" data-setup-speaker="${esc(d.speaker_id)}" ${disabled}>Nie działało poprawnie</button></div>`:''}
 ${busy?uiH`<button class="text-button" data-setup-action="cancel" data-setup-speaker="${esc(d.speaker_id)}" ${disabled}>Anuluj przygotowanie</button>`:''}
 ${!busy&&['ready','error','cancelled','interrupted'].includes(phase)?uiH`<div class="setup-report-actions"><button type="button" class="text-button" data-setup-diagnostics="${esc(d.speaker_id)}" ${setupDiagnosticsBusy.has(d.speaker_id)?'disabled':''}>Pobierz raport diagnostyczny</button><small>Raport pomija dane logowania, nazwy, adresy i treść rozmów. Nie jest wysyłany automatycznie.</small></div>`:''}
 <details class="setup-details"><summary>${uiT('Szczegóły i diagnostyka')}</summary>
 <p class="muted">${d.health?.voice_connected?uiT('Głośnik ma aktywne połączenie głosowe.'):uiT('Połączenie głosowe nie jest obecnie potwierdzone.')}</p>
  ${(d.health?.issues||[]).length?uiH`<ul class="speaker-health-issues" aria-label="Problemy urządzenia">${d.health.issues.map(issue=>uiH`<li><strong>${esc(uiT(issue.message))}</strong>${issue.at?uiH`<br><small>Ostatnio: ${date(issue.at)}</small>`:''}${issue.action==='diagnostics'?window.SpoofoogleI18n.htmlString('<br><a href="#diagnostics">Sprawdź diagnostykę ↗</a>'):''}</li>`).join('')}</ul>`:''}
  <p class="muted">Certyfikaty serwera (wspólne): ${tlsReady?uiT('pliki gotowe'):uiT('do przygotowania automatycznie')}<br>Konfiguracja rozruchowa/OAuth tego głośnika: ${req.private_config?uiT('zapisana'):uiT('brakuje')}<br>Publiczna konfiguracja: ${req.public_config?uiT('gotowa'):uiT('do pobrania')}</p>
 ${setup.mcp_configured===false&&!standalone?mcpConnectionNotice():''}
 ${setup.error_code?.startsWith('tls')||setup.error_code==='issuer_key_required'?window.SpoofoogleI18n.htmlString('<p><a href="#settings">Przejdź do diagnostyki TLS serwera</a></p>'):''}
 </details>
 ${d.profile_ready&&!busy&&!d.actions?.disconnect?uiH`<button type="button" class="text-button" data-remove-speaker="${esc(d.speaker_id)}">Usuń profil ze Spoofoogle</button>`:''}
</section>`;
}

function tlsInstallationSummary(){
 const tls=state.installation_setup?.tls||{};
 return uiH`<section class="card form-card tls-shared-summary"><h2>TLS serwera — wspólny dla wszystkich głośników</h2><p>Pliki certyfikatów: <strong>${tls.ready?uiT('gotowe'):uiT('wymagają przygotowania')}</strong>. Nie wgrywasz ich osobno do urządzeń. „Przygotuj głośnik” automatycznie utworzy brakujący zestaw i przygotuje wybrane urządzenie.</p><p class="muted">Gotowe pliki TLS nie oznaczają, że każdy głośnik je akceptuje. Braki konfiguracji i odrzucenia certyfikatów pokazujemy na kartach poniżej.</p><button class="button secondary" data-prepare-tls ${tlsPrepareBusy||tlsImportBusy||!(tls.can_prepare||tls.can_initialize)?'disabled':''}>${tlsPrepareBusy?'Przygotowywanie…':tls.ready?uiT('Sprawdź wspólny TLS'):uiT('Pobierz i przygotuj wspólny TLS')}</button> <a class="text-button" href="#settings">Zaawansowane opcje TLS ↗</a></section>`;
}

function installationSetupForm(){
 const installation=state.installation_setup||{},tls=installation.tls||{},services=tls.services||[];
 return uiH`<details class="card form-card installation-setup"><summary><strong>Zaawansowane → Diagnostyka instalacji</strong></summary><p class="muted">Wspólne zasoby są przygotowywane automatycznie przez kreator głośnika. Te opcje służą do diagnostyki i przywracania konfiguracji.</p>
 <p role="status">Pliki TLS usług: <strong>${tls.ready?uiT('gotowe'):uiT('wymagają przygotowania')}</strong>. Publiczna konfiguracja: ${installation.public_config?uiT('gotowa'):uiT('do przygotowania w kreatorze głośnika')}.</p>
 <p class="muted">Przy pierwszym przygotowaniu program pobiera przypięte publiczne certyfikaty eMudhra, przygotowuje profil zgodności i tworzy własny losowy klucz serwera oraz certyfikaty usług. Działający zestaw jest zachowywany. TLS jest wspólny dla Gen1 i Gen2; prywatna konfiguracja rozruchowa powstaje osobno dla każdego urządzenia.</p>
 ${tls.message?uiH`<p class="${tls.known_revoked_intermediate?'tls-compatibility-note':'muted'}" role="note">${esc(uiT(tls.message))}</p>`:''}
 ${tls.can_initialize?window.SpoofoogleI18n.htmlString('<p>Nie musisz dostarczać pliku JSON ani kopiować kluczy z innej instalacji. Kliknij przygotowanie poniżej albo użyj kreatora głośnika.</p>'):!tls.can_prepare&&!tls.ready?window.SpoofoogleI18n.htmlString('<p>Istniejący zestaw wymaga diagnostyki lub przywrócenia z kopii. Nie zastępujemy niekompletnych plików nowym kluczem bez sprawdzenia.</p>'):''}
 <button class="button secondary" data-prepare-tls ${tlsPrepareBusy||tlsImportBusy||!(tls.can_prepare||tls.can_initialize)?'disabled':''}>${tlsPrepareBusy?'Przygotowywanie…':tls.ready?uiT('Sprawdź certyfikaty usług'):tls.can_initialize?uiT('Pobierz i przygotuj TLS'):uiT('Przygotuj certyfikaty usług')}</button>
 ${tls.automatic_initialized?window.SpoofoogleI18n.htmlString('<p class="muted">Zestaw tej instalacji został przygotowany automatycznie. Klucze pozostają na serwerze.</p>'):''}
 ${tls.last_checked?uiH`<p class="muted">Ostatnia kontrola: ${esc(new Date(tls.last_checked*1000).toLocaleString(window.SpoofoogleI18n.locale))}. Utworzono certyfikatów: ${(tls.last_generated_hosts||[]).length}.</p>`:''}
 ${services.length?uiH`<details><summary>Certyfikaty wymaganych usług (${services.filter(s=>s.state==='ready').length}/${services.length})</summary><div class="table-wrap"><table><thead><tr><th>Usługa</th><th>Pliki</th><th>Ważność łańcucha do</th></tr></thead><tbody>${services.map(s=>uiH`<tr><td>${esc(s.host)}</td><td>${tag(({ready:uiT('Gotowe'),missing:uiT('Brak'),invalid:uiT('Do przygotowania'),unchecked:uiT('Niezweryfikowane')})[s.state]||uiT('Do sprawdzenia'),s.state==='ready'?'green':'amber')}</td><td>${s.expires?esc(new Date(s.expires).toLocaleDateString(window.SpoofoogleI18n.locale)):'—'}</td></tr>`).join('')}</tbody></table></div></details>`:''}
 <details><summary>Zaawansowane: przywróć własny zestaw TLS</summary><p class="muted">Opcja przywrócenia kopii lub ręcznej konfiguracji. Przy zwykłym dodawaniu głośnika nie jest potrzebna — użyj automatycznego przygotowania.</p><p class="muted">Prywatny plik JSON zawiera chain_pem, leaf_key_pem i issuer_key_pem ze zgodnego zestawu instalacyjnego. Klucze pozostają na serwerze i nie są wyświetlane w panelu. Zmiana wspólnego zestawu wymaga wyłączenia obsługi głośników. Poprawność plików nie zastępuje testu głosowego.</p><input type="file" accept=".json,application/json" id="tls-bundle-file" aria-label="Zestaw TLS serwera"><p role="status" id="tls-bundle-status">${esc(tlsBundleName||uiT('Nie wybrano pliku.'))}</p><button class="button secondary" data-import-tls ${!tlsBundleDraft||tlsImportBusy||tlsPrepareBusy?'disabled':''}>Sprawdź i zapisz zestaw TLS</button></details></details>`;
}

async function downloadSetupDiagnostics(id,button){
 if(setupDiagnosticsBusy.has(id))return;
 setupDiagnosticsBusy.add(id);button.disabled=true;
 try{
  const report=await api('/api/speakers/setup/diagnostics?speaker_id='+encodeURIComponent(id));
  const blob=new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download='spoofoogle-setup-report.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(uiT('Raport gotowy. Przejrzyj go przed dołączeniem do zgłoszenia.'));
 }catch(error){toast(error.message);}finally{setupDiagnosticsBusy.delete(id);if(button.isConnected)button.disabled=false;}
}
$('#main').addEventListener('click',event=>{const button=event.target.closest('[data-setup-diagnostics]');if(button)downloadSetupDiagnostics(button.dataset.setupDiagnostics,button);});
async function setupSpeakerAction(action,id){
 if(setupActionBusy)return;
 const device=state.speakers.find(d=>d.speaker_id===id);if(!device)return;
 setupActionBusy=true;render();
 try{
  const payload=action==='start'?{action,speaker_id:id,allow_google:setupGoogleChoices.get(id)??true,standalone:setupStandaloneDefault(device)}:{action,speaker_id:id,job_id:device.setup?.id};
  await api('/api/speakers/setup',payload);await refresh();toast(action==='cancel'?uiT('Anulowanie zostało zlecone.'):uiT('Stan przygotowania został zapisany.'));
 }catch(error){toast(error.message);}finally{setupActionBusy=false;render();}
}
$('#main').addEventListener('change',async e=>{
 if(e.target.matches('[data-setup-standalone]')){setupStandaloneChoices.set(e.target.dataset.setupStandalone,e.target.checked);render();return;}
 if(e.target.matches('[data-setup-google]'))setupGoogleChoices.set(e.target.dataset.setupGoogle,e.target.checked);
 if(e.target.id!=='tls-bundle-file')return;
 tlsBundleDraft=null;tlsBundleName='';const file=e.target.files?.[0];
 try{if(!file||file.size>80000)throw Error();const value=JSON.parse(await file.text());if(!value||typeof value!=='object'||Array.isArray(value))throw Error();tlsBundleDraft=value;tlsBundleName=file.name;}
 catch{toast(uiT('Nieprawidłowy plik zestawu TLS.'));}render();
});

$('#main').addEventListener('click',async e=>{
 const button=e.target.closest('[data-setup-action]');if(button){setupSpeakerAction(button.dataset.setupAction,button.dataset.setupSpeaker);return;}
 if(e.target.closest('[data-prepare-tls]')){
  if(tlsPrepareBusy||tlsImportBusy)return;
  tlsPrepareBusy=true;render();
  try{const result=await api('/api/setup/tls/prepare',{});await refresh();toast(result.tls.reload_required?uiT('Certyfikaty przygotowane. Uruchom ponownie aktywne głośniki, aby wczytały zmiany.'):result.tls.automatic_initialized?uiT('Nowy zestaw TLS został przygotowany automatycznie. Przejdź do przygotowania głośnika.'):uiText`Certyfikaty sprawdzone. Utworzono: ${result.tls.prepared_hosts.length}. Akceptację potwierdzi test głośnika.`);}
  catch(error){toast(error.message);}finally{tlsPrepareBusy=false;render();}return;
 }
 if(!e.target.closest('[data-import-tls]')||!tlsBundleDraft||tlsImportBusy)return;
 tlsImportBusy=true;render();try{await api('/api/setup/tls',tlsBundleDraft);tlsBundleDraft=null;tlsBundleName='';await refresh();toast(uiT('Zestaw TLS został zweryfikowany i zapisany.'));}catch(error){toast(error.message);}finally{tlsImportBusy=false;render();}
});
setInterval(()=>{if(!document.hidden&&state?.speakers?.some(d=>d.setup?.busy))refresh({background:true});},1000);

function onboardingControls(d){const labels={check:uiT('Sprawdź połączenie'),connect:uiT('Włącz obsługę'),disconnect:uiT('Wyłącz obsługę'),test:uiT('Test głosowy'),bind:uiT('Powiąż z HA'),restart:uiT('Uruchom ponownie'),sync_music:uiT('Odśwież powiązanie muzyki')};const actions=['check',d.actions?.disconnect?'disconnect':'connect','test',...(!d.agent_available&&d.profile_ready?['bind']:[]),'restart','sync_music'];return uiH`<div class="device-onboarding">${speakerSetupCard(d)}<p class="muted">Osobna rozmowa i timery · ${esc(d.room||uiT('Pokój nieprzypisany'))}<br>Automatyczne wznowienie: ${d.resume_on_startup?uiT('włączone'):uiT('wyłączone')}<br>Timery natywne: ${d.native_timers?uiT('włączone'):uiT('dostępne po włączeniu obsługi')}</p><div class="save-row speaker-control-actions"><button class="button secondary" data-speaker-room="${esc(d.speaker_id)}" ${deviceBusy!==null?'disabled':''}>${d.room?uiT('Zmień pokój'):uiT('Przypisz pokój')}</button>${actions.map(action=>uiH`<button class="button ${action==='connect'?'primary':'secondary'}" data-speaker-action="${action}" data-speaker-id="${esc(d.speaker_id)}" ${deviceBusy!==null||d.setup?.busy||!d.actions?.[action]||(action==='connect'&&d.setup&&!d.setup.configuration_ready)?'disabled':''}>${labels[action]}</button>`).join('')}</div></div>`;}

function speakerFirmware(d){const f=d.firmware||{};return uiH`<dl class="speaker-firmware" title="Dane z ostatniego skanowania sieci"><div><dt>Firmware Cast</dt><dd>${esc(f.cast_version||uiT('Nie udało się odczytać'))}</dd></div><div><dt>Kompilacja</dt><dd>${esc(f.build_number||uiT('Brak danych'))}</dd></div></dl>`;}
function devicesPage(){return title(uiT('Głośniki'),uiT('Google Home Mini Gen1 i Nest Mini Gen2 · HA opcjonalny do sterowania domem i pokoi.'),uiH`<button class="button primary" data-action="scan">${icon('scan')} ${scanBusy?'Skanowanie…':uiT('Skanuj sieć')}</button>`)+uiH`<div class="info-banner">${icon('info')}<div>Konfiguracja: Skanuj sieć → Przypisz pokój → Przygotuj głośnik. Kreator sprawdzi TLS, zapisze własną konfigurację urządzenia i przeprowadzi test przed włączeniem obsługi. Każdy aktywny głośnik ma osobny kontekst rozmowy, pokój HA i timery. Test głosowy kończy się po odpowiedzi; włączona obsługa działa do wyłączenia.</div></div>${tlsInstallationSummary()}<div class="devices-grid">${state.speakers.map(d=>uiH`<article class="card device-card ${selectedSpeaker===d.speaker_id?'selected-speaker':''}"><div class="device-top"><div class="speaker-drawing" aria-hidden="true"></div>${speakerStatusTag(d)}</div><h2>${esc(d.name)}</h2><p>${esc(d.model)} · Gen${d.generation} · ${esc(d.room||uiT('Pokój nieprzypisany'))}</p><div class="device-meta"><span>${esc(d.ip)}</span><span>${d.profile_ready?uiT('Profil zapisany'):uiT('Wykryty w sieci')}</span></div>${speakerFirmware(d)}${onboardingControls(d)}<button class="button secondary" data-speaker-details="${esc(d.speaker_id)}">Szczegóły urządzenia ↗</button></article>`).join('')}</div><p class="muted subtle-label">Wspólne modele danych · niezależne sesje głosowe · izolacja sieciowa obejmuje IPv4; IPv6 wymaga reguły routera.</p>`;}

async function speakerAction(action,id){if(deviceBusy!==null)return;deviceBusy=id;render();try{await api('/api/speakers/control',{action,speaker_id:id});toast(({check:uiT('Połączenie sprawdzone.'),connect:uiT('Uruchamiam obsługę głośnika.'),disconnect:uiT('Zatrzymuję obsługę głośnika.'),test:uiT('Test głosowy zlecony. Powiedz Hey Google i zadaj pytanie.'),bind:uiT('Pokój i urządzenie HA zostały odczytane.'),restart:uiT('Ponownie uruchamiam obsługę.'),sync_music:uiT('Powiązanie Music Assistant zostało odświeżone.')})[action]);await refresh();}catch(error){toast(error.message);}finally{deviceBusy=null;render();}}

const settingsSections={speech:'voice',ai:'connections'};
function organizeSettingsPage(main=$('#main')){
 if(!['speech','ai'].includes(page))return;
 const isSpeech=page==='speech';
 const definitions=isSpeech?[['voice',uiT('Głos')],['commands',uiT('Komendy')],['rooms',uiT('Pokoje')]]:[['connections',uiT('Połączenia')],['responses',uiT('Odpowiedzi')],['context',uiT('Kontekst')]];
 const nav=document.createElement('nav');nav.className='settings-sections';nav.setAttribute('aria-label',uiT('Sekcje ustawień'));
 nav.innerHTML=definitions.map(([key,label])=>uiH`<button type="button" class="button secondary" data-settings-section="${key}" aria-controls="settings-section-${key}">${label}</button>`).join('');
 const title=main.querySelector('.page-title');title.after(nav);
 const panels=Object.fromEntries(definitions.map(([key])=>{const el=document.createElement('section');el.id='settings-section-'+key;el.className='settings-section';el.dataset.sectionPanel=key;main.append(el);return [key,el];}));
 const move=(selector,target)=>{const el=main.querySelector(selector);if(el)panels[target].append(el);};
 if(isSpeech){
  move('#whisper-form','voice');move('#piper-form','voice');move('#listening-form','voice');
  move('#music-language-form','commands');move('#voice-commands-form','commands');
  move('.rooms-section','rooms');move('.advanced-rooms','rooms');
  const form=main.querySelector('#whisper-form');if(form){const details=document.createElement('details');details.className='advanced-fields';details.innerHTML=uiH`<summary>Zaawansowane rozpoznawanie</summary>`;form.querySelector('.save-row').before(details);for(const id of ['whisper-beam','whisper-prompt']){const field=main.querySelector('#'+id)?.closest('.field');if(field)details.append(field);}}
 }else{
  move('#ai-backend-form','connections');move('#ha-mcp-form','connections');
  const agent=main.querySelector('#agent-form'),grid=agent?.parentElement;
  if(grid){for(const [index,node] of [...grid.children].entries())panels[index<2?'responses':'context'].append(node);}
 }
 for(const grid of [...main.querySelectorAll(':scope > .settings-grid')])if(!grid.children.length)grid.remove();
 const voiceGrid=main.querySelector(':scope > .listening-grid');if(voiceGrid&&!voiceGrid.children.length)voiceGrid.remove();
 const controls=[main.querySelector(':scope > .speaker-scope'),main.querySelector(':scope > .configuration-status')].filter(Boolean);if(isSpeech)nav.after(...controls);else panels.connections.after(...controls);
 applySettingsSection(main);
}
function applySettingsSection(main=$('#main')){
 if(!['speech','ai'].includes(page))return;
 const active=settingsSections[page];
 for(const panel of main.querySelectorAll('[data-section-panel]'))panel.hidden=panel.dataset.sectionPanel!==active;
 for(const button of main.querySelectorAll('[data-settings-section]')){const selected=button.dataset.settingsSection===active;button.setAttribute('aria-pressed',String(selected));button.classList.toggle('primary',selected);button.classList.toggle('secondary',!selected);}
 for(const el of main.querySelectorAll(':scope>.speaker-scope,:scope>.configuration-status'))el.hidden=page==='ai'?active==='connections':active==='rooms';
}
$('#main').addEventListener('click',e=>{const button=e.target.closest('[data-settings-section]');if(!button)return;settingsSections[page]=button.dataset.settingsSection;applySettingsSection();});

function settingsScopeLabel(global=false){
 if(global)return uiT('Wspólne dla całej instalacji');
 return selectedSpeaker==='all'?uiT('Wspólne ustawienia głośników'):uiText`Ustawienia głośnika: ${state.selected_speaker?.name||state.settings.device.name}`;
}
function annotateSettingsScope(main=$('#main')){
 const shared=['instruction-editor-form','ha-mcp-form','ai-backend-form','environment-form','house-context-form'];
 const scoped=['assistant-identity-form','agent-form','speaker-context-form','device-form','behavior-form','music-language-form','whisper-form','piper-form','listening-form','voice-commands-form'];
 for(const id of [...shared,...scoped]){
  const form=main.querySelector('#'+id);if(!form)continue;
  const label=document.createElement('p');label.className='settings-scope-label';label.textContent=settingsScopeLabel(shared.includes(id));
  const heading=form.querySelector('h2');if(heading)heading.after(label);
 }
 for(const card of main.querySelectorAll('.rooms-section,.installation-setup,.tls-shared-summary')){
  const label=document.createElement('p');label.className='settings-scope-label';label.textContent=settingsScopeLabel(true);
  const heading=card.querySelector('h2,summary');if(heading)heading.after(label);
 }
 const aliases=main.querySelector('#ai-rooms-form');if(aliases){const label=document.createElement('p');label.className='settings-scope-label';label.textContent=settingsScopeLabel();aliases.prepend(label);}
}

function scopePicker(){return uiH`<section class="speaker-scope"><div><label for="speaker-scope">Głośnik</label><select id="speaker-scope"><option value="all" ${selectedSpeaker==='all'?'selected':''}>Wszystkie głośniki</option>${state.speakers.map(d=>uiH`<option value="${esc(d.speaker_id)}" ${selectedSpeaker===d.speaker_id?'selected':''}>${esc(d.name)} · ${esc(d.room||d.model)}</option>`).join('')}</select></div><p>${selectedSpeaker==='all'?(['overview','timers','diagnostics'].includes(page)?uiT('Dane wszystkich głośników.'):uiT('Edytujesz ustawienia domyślne. Głośniki bez własnych ustawień korzystają z tych wartości.')):`${esc(uiT(state.selected_speaker?.status_label))} · ${state.settings.inherited?uiT('Wspólne ustawienia domyślne'):uiT('Indywidualne ustawienia')} · ${uiT('osobny kontekst rozmowy')}`}</p>${selectedSpeaker!=='all'&&!state.settings.inherited?window.SpoofoogleI18n.htmlString('<button type="button" class="button" data-inherit>Przywróć ustawienia domyślne</button>'):''}</section>`;}

async function chooseSpeaker(id){if(selectedSpeaker===id)return;if(dirty||savingSettings||busy){toast(uiT('Najpierw zakończ zapis lub odświeżanie formularza.'));const picker=$('#speaker-scope');if(picker)picker.value=selectedSpeaker;return;}const previous=selectedSpeaker;selectedSpeaker=id;stateEpoch++;$('#main').inert=true;try{const ok=await refresh();if(!ok)selectedSpeaker=previous;speakerStorage.set(selectedSpeaker);render();}finally{$('#main').inert=false;}}

function showSpeaker(id){const d=state.speakers.find(s=>s.speaker_id===id);if(!d)return;$('#detail-content').innerHTML=uiH`<h2>${esc(d.name)}</h2><p>${speakerStatusTag(d)}</p><dl><dt>Model</dt><dd>${esc(d.model)} · Gen${d.generation}</dd><dt>Adres</dt><dd>${esc(d.ip)}</dd><dt>Pokój HA</dt><dd>${esc(d.room||uiT('Nieprzypisany'))}</dd><dt>Rozmowa</dt><dd>Osobna pamięć i kontekst</dd><dt>Music Assistant</dt><dd>${d.music_configured?uiT('Powiązany: ')+esc(d.music_entity_id):uiT('Brak powiązania')}</dd><dt>Timery</dt><dd>Przypisane do tego głośnika</dd></dl>${speakerFirmware(d)}<button class="button primary" data-choose-speaker="${esc(d.speaker_id)}">Wybierz głośnik i pokaż ustawienia</button>`;$('#detail-dialog').showModal();}

function assistantPreferenceFields(a){
 return uiH`<details class="advanced-fields"><summary>Jednostki i czas</summary><div class="settings-grid"><div class="field"><label for="assistant-temperature">Jednostka temperatury</label><select id="assistant-temperature" name="temperature_unit"><option value="celsius" ${(a.temperature_unit||'celsius')==='celsius'?'selected':''}>Celsjusz · °C</option><option value="fahrenheit" ${a.temperature_unit==='fahrenheit'?'selected':''}>Fahrenheit · °F</option></select></div><div class="field"><label for="assistant-time-format">Format godziny</label><select id="assistant-time-format" name="time_format"><option value="24h" ${(a.time_format||'24h')==='24h'?'selected':''}>24 h · 18:30</option><option value="12h" ${a.time_format==='12h'?'selected':''}>12 h · 6:30 PM</option></select></div><div class="field"><label for="assistant-timezone">Strefa czasowa</label><input id="assistant-timezone" name="timezone" value="${esc(a.timezone||'server')}" maxlength="80" list="assistant-timezones" required><datalist id="assistant-timezones"><option value="server"></option><option value="UTC"></option><option value="Europe/Warsaw"></option><option value="Europe/London"></option><option value="America/New_York"></option><option value="Asia/Tokyo"></option></datalist><small>server oznacza strefę systemu serwera. Możesz wpisać nazwę IANA, np. Europe/Warsaw.</small></div></div><p class="muted">Ustawienia trafiają do kontekstu AI od kolejnego pytania. Nie zmieniają jednostek ani zegara urządzeń.</p></details>`;
}

function agentPage(){const a=state.settings.agent;const backend=state.ai_backend?.backend||state.settings.backend;return title(uiT('Asystent, po Twojemu.'),uiT('Wybierz połączenie AI i zachowaj kontekst domu oraz osobne rozmowy głośników.'))+uiH`${aiBackendForm()}${scopePicker()}${configurationBanner()}<div class="settings-grid"><form class="card form-card" id="agent-form"><h2>Parametry odpowiedzi</h2><p class="muted">Zmiany dotyczą kolejnych pytań w bieżącym wyborze głośnika.</p><div class="field"><label for="effort">Effort modelu (CLI / API)</label><select name="reasoning_effort" id="effort"><option value="low" ${a.reasoning_effort==='low'?'selected':''}>Niski — szybkie odpowiedzi</option><option value="medium" ${a.reasoning_effort==='medium'?'selected':''}>Średni — więcej analizy</option><option value="high" ${a.reasoning_effort==='high'?'selected':''}>Wysoki — złożone zadania</option></select><small>Wartość jest wysyłana do wybranego backendu przy kolejnym pytaniu. Dotyczy wybranego głośnika lub wartości domyślnych. Wyższy effort może wydłużyć odpowiedź.</small></div><div class="field"><label for="style">Styl odpowiedzi</label><select name="reply_style" id="style"><option value="concise" ${a.reply_style==='concise'?'selected':''}>Krótko i konkretnie</option><option value="normal" ${a.reply_style==='normal'?'selected':''}>Zwięzłe wyjaśnienia</option></select></div>${assistantPreferenceFields(a)}<div class="save-row"><span>Bez restartu serwera</span><button class="button primary">Zapisz preferencje</button></div></form><section class="card form-card"><h2>Najpierw lokalne HA</h2><p class="muted">Proste polecenia mogą działać bez czekania na model. Bieżące ustawienie zmienisz w ustawieniach panelu.</p><div class="info-banner">${icon('bolt')}<div>${state.settings.local_first?uiT('Lokalna obsługa jest włączona.'):uiT('Lokalna obsługa jest wyłączona.')}<br>Jeśli HA nie dopasuje wypowiedzi, zapytanie przechodzi do AI.</div></div><p class="muted">Ograniczenia encji i operacji dla obu ścieżek pozostają osobnym zadaniem w planie.</p><a class="button secondary" href="#settings">Ustawienia obsługi ↗</a></section>${contextForms()}</div>`;}

function diagnosticsPage(){return title(uiT('Mniej zgadywania. Więcej danych.'),uiT('Sprawdź, gdzie znika czas i którą ścieżką przeszło polecenie.'))+arbitrationView()+uiH`<div class="overview-grid"><section class="card"><div class="card-heading"><div><h2>Rozkład czasu odpowiedzi</h2><p>Ostatnie 6 odpowiedzi głosowych · bez czasu odtwarzania audio</p></div>${tag(uiT('Rzeczywiste pomiary'),'green')}</div>${chart(state.turns)}</section><section class="card form-card"><h2>Zdrowie usług</h2><div class="service-list">${[['mini-voice.service',uiT('Serwer głosowy'),uiT('Whisper, AI i Piper')],['mini-network.service',uiT('Połączenie Mini'),uiT('Lokalne DNS, NTP i transport')],['mini-device-manager.service',uiT('Menedżer głośników'),uiT('Proces zarządzający urządzeniami')],['mini-panel.service',uiT('Panel WWW'),uiT('Interfejs i diagnostyka')]].filter(([key])=>state.environment?.installation?.legacy_primary!==false||!['mini-voice.service','mini-network.service'].includes(key)).map(([key,name,sub])=>uiH`<div class="service-row"><div>${name}<small>${sub}</small>${key==='mini-device-manager.service'?uiH`<small>${uiText`Połączenia głosowe: ${state.speakers.filter(d=>d.health?.voice_connected===true).length} z ${state.speakers.length}`}</small>`:''}</div>${tag(state.services[key]?.state==='active'?(key==='mini-device-manager.service'?uiT('Proces uruchomiony'):uiT('Działa')):state.services[key]?.state||uiT('Nieustalone'),state.services[key]?.state==='active'?'green':'amber')}</div>`).join('')}</div></section></div><section class="card table-card"><div class="card-heading"><h2>Historia obsługi</h2><span class="subtle-label">Ostatnie ${state.turns.length} prób</span></div>${recentTable(state.turns,true)}</section><section class="card"><div class="card-heading"><div><h2>Diagnostyka transkrypcji</h2><p>${state.settings.diagnostics_enabled?(state.settings.diagnostics_until?uiT('Włączona do ')+date(state.settings.diagnostics_until):uiT('Włączony zapis transkrypcji')):uiT('Zapis tekstu jest wyłączony. Nie zapisujemy nagrań mikrofonu.')}</p></div><a href="#settings" class="text-button">Ustawienia ↗</a></div>${state.transcripts.length?state.transcripts.slice().reverse().map(t=>uiH`<div class="transcript"><span class="subtle-label">${date(t.recorded_utc_seconds)} · ${esc(t.device_name||'')} · ${esc(t.route)} ${t.error_code?'· '+esc(t.error_code):''}</span><p>${esc(t.transcript)}</p></div>`).join(''):window.SpoofoogleI18n.htmlString('<div class="empty">Brak zapisanych transkrypcji.<br>Zapis i czas przechowywania zmienisz w ustawieniach.</div>')}</section>`;}

function settingsPage(){const s=state.settings;return title(uiT('Ustawienia przestrzeni'),uiT('Zmiany w tych formularzach dotyczą kolejnych poleceń, bez restartu usług.'))+environmentForm()+installationSetupForm()+arbitrationSettings()+scopePicker()+configurationBanner()+uiH`<div class="settings-grid"><form id="device-form" class="card form-card" ${selectedSpeaker==='all'?'hidden':''}><h2>Wybrany głośnik</h2><p class="muted">Nazwa dotyczy tego profilu. Pokój zmienisz przyciskiem poniżej. Przypisanie jest zapisywane w HA; rozmowa i timery są niezależne od innych głośników.</p><div class="field"><label for="device-name">Nazwa w panelu</label><input id="device-name" name="name" value="${esc(s.device.name)}" minlength="1" maxlength="80" required></div><div class="field"><label for="device-room">Pokój HA</label><input id="device-room" name="room" value="${esc(s.device.room)}" readonly><button type="button" class="button secondary" data-speaker-room="${esc(selectedSpeaker)}">Zmień przypisanie w HA</button></div><div class="field"><label>Adres głośnika</label><input value="${esc(s.device.ip)}" readonly aria-label="Adres IP głośnika"></div><div class="save-row"><span>Dotyczy wybranego głośnika</span><button class="button primary">Zapisz głośnik</button></div></form><form id="behavior-form" class="card form-card"><h2>Obsługa i prywatność</h2><p class="muted">Kontroluj lokalną ścieżkę i czasową diagnostykę.</p><div class="toggle-field"><input id="local-first" name="local_first" type="checkbox" ${state.selected_speaker?.standalone?'disabled':''} ${s.local_first?'checked':''}><div><label for="local-first">Preferuj lokalne Home Assistant</label><p>Najpierw dopasowanie w HA, a dopiero potem AI. Zalecane dla szybkiego sterowania.</p>${state.selected_speaker?.standalone?uiH`<p>Ten głośnik działa bez HA. Najpierw zmapuj jego lokalny pokój z Home Assistant.</p><a class="text-button" href="#speech" data-open-local-rooms>Przejdź do mapowania pokoi ↗</a>`:''}</div></div><div class="toggle-field"><input id="diagnostic-enabled" name="diagnostics_enabled" type="checkbox" ${s.diagnostics_enabled?'checked':''}><div><label for="diagnostic-enabled">Zapisuj transkrypcje</label><p>Historia rozpoznanych wypowiedzi i wyniku HA, bez nagrań audio. Starsze wpisy są automatycznie usuwane.</p></div></div>${retentionField(s)}<div class="info-banner">${icon('shield')}<div>Nagrania mikrofonu: ${s.recordings_enabled?uiT('włączone w konfiguracji serwera'):uiT('wyłączone')}.<br>Ograniczenia sterowania encjami HA pozostają do wdrożenia.</div></div><div class="save-row"><span>Zapis ustawień dotyczy kolejnych wypowiedzi</span><button class="button primary">Zapisz ustawienia</button></div></form><section class="card form-card"><h2>Serwer asystenta</h2><div class="service-list"><div class="service-row"><span>Procesory VM</span><strong>${state.host.vcpus} vCPU</strong></div><div class="service-row"><span>Wolne miejsce</span><strong>${gib(state.host.disk_free_bytes)} GiB</strong></div><div class="service-row"><span>Panel</span><strong>v${esc(state.version)}</strong></div></div></section><section class="card form-card context-effective"><h2>Konfiguracja odczytana z backendu</h2><details><summary>Pokaż wszystkie ustawienia tego wyboru</summary><textarea readonly rows="18" aria-label="Konfiguracja backendu">${esc(JSON.stringify(state.settings,null,2))}</textarea></details></section></div>`;}
// Preserve reading position only while refreshing the same page and speaker.
let renderedViewKey=null;

function panelViewKey(){return page+'|'+selectedSpeaker;}

function captureReadingPosition(){
 if(renderedViewKey!==panelViewKey())return null;
 const main=$('#main'), active=document.activeElement;
 const fields=Array.from(main.querySelectorAll('textarea,input,select')).map((element,index)=>({
  id:element.id,form:element.form?.id,name:element.name,index,tag:element.tagName,
  top:element.scrollTop,left:element.scrollLeft,focused:element===active,
  start:element.selectionStart,end:element.selectionEnd,direction:element.selectionDirection
 }));
 return {key:panelViewKey(),x:window.scrollX,y:window.scrollY,fields,
  details:Array.from(main.querySelectorAll('details')).map(element=>element.open)};
}

function restoreReadingPosition(view){
 if(!view||view.key!==panelViewKey())return;
 const elements=Array.from($('#main').querySelectorAll('textarea,input,select'));
 $('#main').querySelectorAll('details').forEach((element,index)=>{if(index<view.details.length)element.open=view.details[index];});
 for(const field of view.fields){
  const element=field.id?elements.find(e=>e.id===field.id):elements.find(e=>field.form&&e.form?.id===field.form&&e.name===field.name)||elements[field.index];
  if(!element||element.tagName!==field.tag)continue;
  if(field.focused){
   element.focus({preventScroll:true});
   if(typeof field.start==='number'&&typeof element.setSelectionRange==='function'){
    try{element.setSelectionRange(field.start,field.end,field.direction||'none');}catch{}
   }
  }
  element.scrollTop=field.top;element.scrollLeft=field.left;
 }
 window.scrollTo(view.x,view.y);
}

function render({background=false}={}){if(!state)return;$('#panel-version').textContent=state.version||'—';updateConfigurationStatus();$('#breadcrumb').textContent=uiT(pages[page]);document.querySelectorAll('[data-page]').forEach(e=>e.classList.toggle('active',e.dataset.page===page));$('#device-count').textContent=state.devices.length;const healthy=state.services['mini-panel.service']?.state==='active';$('#connection').innerHTML=uiH`<span class="status-dot"></span>${healthy?uiT('Panel działa'):uiT('Sprawdź usługi')}`;$('#connection').classList.toggle('offline',!healthy);$('#last-update').textContent=uiT('Aktualizacja ')+date(state.timestamp);updateSpeechStatus();if(((!background&&dirty)||previewBusy||!($('#voice-sample')?.paused??true))&&(page==='settings'||page==='ai'||page==='speech'||page==='timers'||page==='setup'))return;const draftRevisions=new Map([...document.querySelectorAll('#main form')].filter(f=>dirtyForms.has(f.id)).map(f=>[f.id,{revision:f.dataset.revision,environmentRevision:f.dataset.environmentRevision,backendRevision:f.dataset.backendRevision}]));const readingPosition=captureReadingPosition(),next=document.createElement('div');next.innerHTML=(['overview','timers','diagnostics','speech'].includes(page)?scopePicker():'')+(typeof wizardResumeBanner==='function'?wizardResumeBanner():'')+(['ai','settings','updates'].includes(page)?'':configurationBanner())+({setup:typeof installationWizardPage==='function'?installationWizardPage:()=>'',overview,timers:timersPage,devices:devicesPage,ai:agentPage,diagnostics:diagnosticsPage,settings:settingsPage,updates:updatesPage,speech:speechPage}[page])();organizeSettingsPage(next);annotateSettingsScope(next);if(page==='speech'&&typeof localRoomsPanel==='function')next.querySelector('#settings-section-rooms').insertAdjacentHTML('beforeend',localRoomsPanel());if(background&&renderedViewKey===panelViewKey())patchChildren($('#main'),next);else $('#main').replaceChildren(...next.childNodes);document.querySelectorAll('#main form').forEach(f=>{const draft=draftRevisions.get(f.id);if(draft){for(const [key,value] of Object.entries(draft))if(value!==undefined)f.dataset[key]=value;return;}f.dataset.revision=state.settings.revision||'';f.dataset.environmentRevision=state.environment?.revision||''});document.querySelectorAll('[data-width]').forEach(e=>e.style.width=Math.max(0,Number(e.dataset.width))+'%');document.querySelectorAll('[data-color]').forEach(e=>e.style.backgroundColor=e.dataset.color);document.querySelectorAll('[data-action="scan"]').forEach(e=>e.disabled=scanBusy);updateSpeechStatus();syncAiProviderFields();updateAiBackendStatus();if((page==='speech'||page==='setup'&&state.onboarding?.step==='ha')&&state.ai_backend?.mcp_configured&&areaState===null&&!areasLoading)loadAreas();renderedViewKey=panelViewKey();if(!background)restoreReadingPosition(readingPosition);if(typeof installationWizardAfterRender==='function')installationWizardAfterRender();}

async function refresh({background=false}={}){if(busy||savingSettings||$('#app').hidden)return false;busy=true;const epoch=stateEpoch,scope=selectedSpeaker;try{let fresh;try{fresh=await api('/api/state?speaker='+encodeURIComponent(scope));}catch(error){if(scope==='all'||error.status!==400)throw error;selectedSpeaker='all';speakerStorage.set('all');fresh=await api('/api/state?speaker=all');}if(epoch!==stateEpoch||scope!==selectedSpeaker&&fresh.selection!==selectedSpeaker)return false;reconcileSpeakerModeDrafts(state,fresh);state=fresh;if(typeof wizardAutoRoute==='function')wizardAutoRoute();if(fresh.selection&&fresh.selection!==selectedSpeaker){selectedSpeaker=fresh.selection;speakerStorage.set(selectedSpeaker);}render({background});return true;}catch(error){$('#connection').textContent=uiT('Brak połączenia');$('#connection').classList.add('offline');toast(error.message);return false;}finally{busy=false;}}

function route(){const next=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'overview';if((dirty||savingSettings)&&next!==page){history.replaceState(null,'','#'+page);toast(uiT('Najpierw zapisz zmiany formularza.'));return;}if(dirty&&next===page)return;page=next;dirty=false;dirtyForms.clear();if(page!=='speech'&&previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}render();}

async function scan(){if(scanBusy)return;scanBusy=true;render();toast(uiT('Szukam głośników w sieci lokalnej…'));try{const result=await api('/api/discover',{});toast(uiText`Skan zakończony. Wykryte głośniki: ${result.found}.`);await refresh();}catch(error){toast(error.message);}finally{scanBusy=false;render();}}
$('#main').addEventListener('input',e=>{const form=e.target.closest('form');if(form){dirtyForms.add(form.id);dirty=true;updateConfigurationStatus();}updateSpeechStatus();});
$('#main').addEventListener('click',e=>{const room=e.target.closest('[data-speaker-room]');if(room){openSpeakerRoom(room.dataset.speakerRoom);return;}const action=e.target.closest('[data-speaker-action]');if(action){speakerAction(action.dataset.speakerAction,action.dataset.speakerId);return;}const details=e.target.closest('[data-speaker-details]');if(details){showSpeaker(details.dataset.speakerDetails);return;}const scanButton=e.target.closest('[data-action="scan"]');if(scanButton){scan();return;}const choose=e.target.closest('[data-choose-speaker]');if(choose)chooseSpeaker(choose.dataset.chooseSpeaker);});
$('#main').addEventListener('change',e=>{if(e.target.id==='speaker-scope')chooseSpeaker(e.target.value);});
$('#detail-content').addEventListener('click',e=>{const choose=e.target.closest('[data-choose-speaker]');if(choose){$('#detail-dialog').close();chooseSpeaker(choose.dataset.chooseSpeaker);location.hash='settings';}});

$('#main').addEventListener('submit',async e=>{e.preventDefault();const form=e.target,button=form.querySelector('button[type="submit"],button:not([type])');const values=new FormData(form);let data;if(form.id==='instruction-editor-form'){const overrides=structuredClone(state.settings.context?.instruction_overrides||{});overrides[form.dataset.instructionLanguage]=form.dataset.instructionRestore==='true'?null:String(values.get('base_instructions')||'');data={context:{instruction_overrides:overrides}};}else if(form.id==='house-context-form')data={context:{shared:values.get('shared')}};else if(form.id==='speaker-context-form')data={context:{speaker:values.get('speaker')}};else if(form.id==='assistant-identity-form')data={agent:{assistant_name:values.get('assistant_name'),grammatical_gender:values.get('grammatical_gender')}};else if(form.id==='agent-form')data={agent:{reasoning_effort:values.get('reasoning_effort'),reply_style:values.get('reply_style'),temperature_unit:values.get('temperature_unit'),time_format:values.get('time_format'),timezone:values.get('timezone')}};else if(form.id==='device-form')data={name:values.get('name'),room:values.get('room')};else if(form.id==='listening-form')data={speech:{speech_end_silence:Number(values.get('speech_end_silence')),speech_endpoint_mode:values.get('speech_endpoint_mode')||'observe',followup_idle_seconds:Number(values.get('followup_idle_seconds'))}};else if(form.id==='voice-commands-form'){try{data={speech:{voice_command_profiles:voiceCommandEdits(form,values)}};}catch(error){toast(error.message);return;}}else if(form.id==='music-language-form'){try{const aliases={};for(const line of String(values.get('music_aliases')||'').split('\n').filter(x=>x.trim())){const i=line.indexOf('=>');if(i<1||!line.slice(i+2).trim())throw Error(uiT('Każdy alias musi mieć format: wypowiedź => poprawna wypowiedź.'));const key=line.slice(0,i).trim();if(Object.keys(aliases).some(k=>k.toLocaleLowerCase()===key.toLocaleLowerCase()))throw Error(uiT('Powtórzony alias.'));aliases[key]=line.slice(i+2).trim();}data={speech:{music_language:values.get('music_language'),music_aliases:aliases}};}catch(error){toast(error.message);return;}}else if(form.id==='whisper-form')data={speech:{whisper_language:values.get('whisper_language'),whisper_prompt:values.get('whisper_prompt'),whisper_model:values.get('whisper_model'),whisper_beam_size:Number(values.get('whisper_beam_size'))}};else if(form.id==='piper-form')data={speech:{speech_language:values.get('speech_language'),piper_voice:values.get('piper_voice'),piper_speed:Number(values.get('piper_speed')),speech_delivery_mode:values.get('speech_delivery_mode')||'buffered'}};else if(form.id==='ai-rooms-form'){try{const aliases={};for(const line of values.get('room_aliases').split('\n').filter(x=>x.trim())){const colon=line.indexOf(':');if(colon<1)throw Error(uiT('Każda linia: nazwa pokoju HA: alias, alias'));const name=line.slice(0,colon).trim().toLowerCase();if(Object.hasOwn(aliases,name))throw Error(uiT('Powtórzona nazwa pokoju: ')+name);aliases[name]=line.slice(colon+1).split(',').map(x=>x.trim()).filter(Boolean);}data={speech:{room_aliases:aliases}};}catch(error){toast(error.message);return;}}else if(form.dataset.area){await saveArea(form,values);return;}else if(form.id==='behavior-form')data={local_first:values.has('local_first'),diagnostics_enabled:values.has('diagnostics_enabled'),transcript_retention_minutes:Number(values.get('transcript_retention_minutes'))};else return;if(form.id==='behavior-form'&&$('#local-first')?.disabled)delete data.local_first;if(savingSettings){toast(uiT('Trwa zapis ustawień.'));return;}button.disabled=true;form.inert=true;savingSettings=true;try{const result=await saveConfiguration(data,form.dataset.revision);const canonical=data.context?result.context:data.speech?result.speech:data.agent?result.agent:{...result,...result.device};for(const name of Object.keys(data.context||data.speech||data.agent||data)){const el=form.elements.namedItem(name);if(!el||!Object.hasOwn(canonical,name))continue;let value=canonical[name];if(name==='room_aliases')value=Object.entries(value).map(([k,v])=>k+': '+v.join(', ')).join('\n');else if(Array.isArray(value))value=value.join('\n');if(el.type==='checkbox')el.checked=value===true;else el.value=value;}dirtyForms.delete(form.id);dirty=dirtyForms.size>0;document.querySelectorAll('#main form').forEach(f=>f.dataset.revision=result.revision);render();toast(result.runtime?.state==='ready'?uiT('Zapis potwierdzony. Proces odczytał ustawienia.'):uiT('Zapis potwierdzony przez backend. ')+uiT(result.runtime?.message||''));}catch(error){toast(error.message);}finally{savingSettings=false;if(form.isConnected)form.inert=false;if(button.isConnected)button.disabled=false;}});
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;$('#login-error').textContent='';try{await api('/api/login',{password:$('#password').value});$('#password').value='';$('#login').hidden=true;$('#app').hidden=false;await refresh();}catch(error){$('#login-error').textContent=uiT(error.message);}finally{button.disabled=false;}});
document.querySelectorAll('[data-logout]').forEach(button=>button.addEventListener('click',async()=>{try{await api('/api/logout',{});}finally{showLogin();}}));$('#refresh').addEventListener('click',()=>refresh());$('#close-dialog').addEventListener('click',()=>$('#detail-dialog').close());window.addEventListener('hashchange',route);hydrateIcons();route();
(async()=>{try{const session=await api('/api/session');$('#setup-hint').hidden=session.configured;if(session.authenticated){$('#login').hidden=true;$('#app').hidden=false;await refresh();}}catch(error){$('#login-error').textContent=error.message;}})();setInterval(()=>{if(!document.hidden)refresh({background:true});},5000);

function voiceLabel(v){return `${v.name} · ${v.quality}${v.installed?uiT(' · zainstalowany'):uiText` · ${Math.round(v.size_bytes/1048576)} MB do pobrania`}`;}

const commandLines=value=>String(value).split('\n').map(s=>s.trim()).filter(Boolean);
const VOICE_COMMAND_ACTIONS=['timer_create','timer_cancel','timer_cancel_all','timer_list','timer_silence','timer_stop','conversation_end','ha_sync','ha_sync_status'];
function commandFieldPhrases(profile,key){if(profile.phrases)return profile.phrases[key]||[];return [...new Set((profile.use_defaults&&!(profile.replace_actions||[]).includes(key)?profile.defaults[key]||[]:[]).concat(profile.custom[key]||[]))];}
function voiceCommandEdits(form,values){
 const code=form.dataset.language,c=state.settings.voice_commands,profiles=structuredClone(state.settings.speech.voice_command_profiles||{});
 const selected=structuredClone(profiles[code]||{}),fields=[...VOICE_COMMAND_ACTIONS,...['seconds','minutes','hours'].map(x=>'unit_'+x),'number_aliases'];
 const changed=fields.filter(name=>form.elements[name].dataset.commandReset==='true'||JSON.stringify(commandLines(values.get(name)||''))!==JSON.stringify(commandLines(form.elements[name].defaultValue)));
 if(!changed.length)return profiles;
 selected.phrases||={};selected.units||={};selected.numbers||={};
 let actions=new Set(selected.replace_actions||[]),units=new Set(selected.replace_units||[]);
 if(selected.use_defaults===false){actions=new Set(VOICE_COMMAND_ACTIONS);selected.use_defaults=true;}
 for(const name of changed){
  const entries=commandLines(values.get(name)||''),reset=form.elements[name].dataset.commandReset==='true';
  if(VOICE_COMMAND_ACTIONS.includes(name)){
   const defaults=c.defaults[name]||[],replacement=!reset&&defaults.some(x=>!entries.includes(x));
   replacement?actions.add(name):actions.delete(name);
   const custom=reset?[]:replacement?entries:entries.filter(x=>!defaults.includes(x));
   if(custom.length||replacement||name==='conversation_end')selected.phrases[name]=custom;else delete selected.phrases[name];
  }else if(name.startsWith('unit_')){
   const key=name.slice(5),defaults=c.default_units[key]||[],replacement=!reset&&defaults.some(x=>!entries.includes(x));
   replacement?units.add(key):units.delete(key);
   const custom=reset?[]:replacement?entries:entries.filter(x=>!defaults.includes(x));
   if(custom.length||replacement)selected.units[key]=custom;else delete selected.units[key];
  }else{
   const numbers={};
   if(!reset)for(const row of entries){const match=row.match(/^(.+?)\s*=\s*([0-9]+)$/);if(!match)throw Error(uiT('Liczebniki wpisz jako słowo = liczba.'));const word=match[1].trim();if(Object.hasOwn(numbers,word))throw Error(uiT('Powtórzony liczebnik.'));numbers[word]=Number(match[2]);}
   const defaults=c.default_numbers||{},replacement=!reset&&Object.entries(defaults).some(([word,count])=>numbers[word]!==count);
   selected.replace_numbers=replacement;selected.numbers=reset?{}:replacement?numbers:Object.fromEntries(Object.entries(numbers).filter(([word,count])=>defaults[word]!==count));
  }
 }
 selected.use_defaults??=true;selected.replace_actions=[...actions];selected.replace_units=[...units];profiles[code]=selected;return profiles;
}
function commandSource(profile,kind,key,name){
 const own=profile.sources? (kind==='numbers'?profile.sources.numbers:profile.sources[kind]?.[key])==='custom':kind==='phrases'?((profile.replace_actions||[]).includes(key)||!!profile.custom[key]?.length||profile.use_defaults===false):false;
 return '<small class="command-source">'+(own?uiT('Własne'):uiT('Z zestawu')+' '+esc(profile.base_language.toUpperCase()))+(own?' · <button type="button" class="text-button" data-reset-command-field="'+esc(name)+'">'+uiT('Przywróć z zestawu')+'</button>':'')+'</small>';
}
function resetCommandField(form,name){
 const c=state.settings.voice_commands,field=form.elements[name];
 field.value=name==='number_aliases'?Object.entries(c.default_numbers||{}).map(([word,count])=>word+' = '+count).join('\n'):name.startsWith('unit_')?(c.default_units[name.slice(5)]||[]).join('\n'):(c.defaults[name]||[]).join('\n');
 field.dataset.commandReset='true';
}

function voiceCommandsForm(){
 const c=state.settings.voice_commands;if(!c)return '';
 const labels={timer_create:uiT('Ustawienie timera'),timer_cancel:uiT('Anulowanie timera'),timer_cancel_all:uiT('Anulowanie wszystkich timerów'),timer_list:uiT('Lista i pozostały czas timerów'),timer_silence:uiT('Wyciszenie dzwoniącego timera'),timer_stop:uiT('Krótkie zatrzymanie dzwoniącego timera'),conversation_end:uiT('Zakończenie rozmowy'),ha_sync:uiT('Synchronizacja urządzeń HA'),ha_sync_status:uiT('Status synchronizacji HA')};
 return uiH`<form id="voice-commands-form" class="card form-card voice-commands-form" data-language="${esc(c.language)}"><h2>Komendy lokalne</h2><p>${uiT('Język komend wynika z Whispera. Używamy pasującego zestawu językowego, a gdy go brakuje — angielskiego. Tryb auto używa EN. Własne zmiany pozostają osobne dla każdego języka.')}</p><p><strong>${uiT('Whisper:')} ${esc(c.language)} · ${uiT('Komendy domyślne:')} ${esc(c.base_language.toUpperCase())}</strong></p><p class="muted">Zmień, usuń lub dopisz frazy w polach i zapisz. Każda fraza w osobnej linii.</p><div class="voice-command-grid">${VOICE_COMMAND_ACTIONS.map(key=>uiH`<div class="field"><label for="command-${key}">${labels[key]}</label>${commandSource(c,'phrases',key,key)}<textarea id="command-${key}" name="${key}" rows="3" maxlength="6400">${esc(commandFieldPhrases(c,key).join('\n'))}</textarea></div>`).join('')}</div><p class="muted">Każda fraza w osobnej linii. Dopasowujemy całą wypowiedź. W ustawianiu timera użyj {duration}, opcjonalnie {name}; w anulowaniu możesz użyć {name}. To zwykły tekst, bez wyrażeń regularnych.</p><p class="muted">Krótkie zatrzymanie działa tylko na dzwoniące timery tego głośnika. Zakończenie rozmowy nie anuluje pozostałych timerów. Dotychczasowe własne komendy kończące pozostają zachowane.</p><details><summary>Jednostki czasu i liczebniki</summary><p class="muted">Pola zawierają jednostki i liczebniki dla wybranego języka. Zmień lub dopisz po jednym słowie w linii. Liczebniki mają format: słowo = liczba. Cyfry działają niezależnie od tej listy.</p><div class="voice-command-grid">${[['seconds',uiT('Sekundy')],['minutes',uiT('Minuty')],['hours',uiT('Godziny')]].map(([key,label])=>uiH`<div class="field"><label for="command-unit-${key}">${label}</label>${commandSource(c,'units',key,'unit_'+key)}<textarea id="command-unit-${key}" name="unit_${key}" rows="3">${esc((c.units[key]||[]).join('\n'))}</textarea></div>`).join('')}<div class="field"><label for="command-numbers">Liczebniki</label>${commandSource(c,'numbers',null,'number_aliases')}<textarea id="command-numbers" name="number_aliases" rows="3">${esc(Object.entries(c.numbers||{}).map(([key,value])=>key+' = '+value).join('\n'))}</textarea></div></div></details><div class="save-row"><button type="button" class="button secondary" data-reset-voice-commands>Przywróć domyślne</button><button class="button primary">Zapisz komendy lokalne</button></div><p class="muted">Polecenia muzyczne i ich aliasy ustawisz w sekcji powyżej. W trybie automatycznym ich język również wynika z Whispera; ręczny wybór pozostaje dostępny.</p></form>`;
}
$('#main').addEventListener('click',e=>{const single=e.target.closest('[data-reset-command-field]'),all=e.target.closest('[data-reset-voice-commands]');if(!single&&!all)return;const form=$('#voice-commands-form');for(const name of single?[single.dataset.resetCommandField]:[...VOICE_COMMAND_ACTIONS,'unit_seconds','unit_minutes','unit_hours','number_aliases'])resetCommandField(form,name);form.dispatchEvent(new Event('input',{bubbles:true}));});
$('#main').addEventListener('input',e=>{if(e.target.matches('#voice-commands-form textarea'))delete e.target.dataset.commandReset;});

function speechPage(){if(!state.settings.speech||!state.voice_catalog)return title(uiT('Mowa i pokoje'),uiT('Aktualizacja jest przygotowana. Trzeba jeszcze uruchomić instalator na Ubuntu.'));const s=state.settings.speech,c=state.voice_catalog.voices;return title(uiT('Słowa, pokoje i Twój głos.'),uiT('Konfiguracja działa od kolejnej wypowiedzi. Obecne podpowiedzi zostały zachowane.'))+uiH`<form id="music-language-form" class="card form-card"><h2>Lokalne polecenia muzyczne</h2><p class="muted">Reguły HassIL obsługują wykonawców oraz zatrzymanie i pauzę na bieżącym głośniku. Własne poprawki są opcjonalne i dotyczą całych wypowiedzi; nie zmieniają zapisanej transkrypcji.</p><div class="field"><label for="music-language">Język reguł muzycznych</label><select name="music_language" id="music-language">${[['auto',uiT('Według języka rozpoznawania Whispera')],...Object.entries(state.settings.music_languages||{})].map(([value,label])=>uiH`<option value="${value}" ${(s.music_language||'auto')===value?'selected':''}>${label}</option>`).join('')}</select><small>Język reguł określa rozpoznawane polecenia. Odpowiedzi używają języka odpowiedzi asystenta. Własne aliasy pozostają bez zmian.</small></div><div class="field"><label for="music-aliases">Własne aliasy wypowiedzi — opcjonalne</label><textarea id="music-aliases" name="music_aliases" rows="4" placeholder="błędna wypowiedź => poprawna wypowiedź">${esc(Object.entries(s.music_aliases||{}).map(([a,b])=>a+' => '+b).join('\n'))}</textarea><small>Jedna para w wierszu. Domyślnie puste. Poprawiona wypowiedź musi pasować do reguł wybranego języka.</small></div><div class="save-row"><span>Ustawienia bieżącego wyboru głośnika</span><button class="button primary">Zapisz reguły muzyczne</button></div></form><div class="settings-grid"><form id="whisper-form" class="card form-card"><h2>Słownik Whispera</h2><p class="muted">To te słowa i przykłady, które wcześniej dodawaliśmy w kodzie. Pomagają rozpoznać nazwy i formy „włącz / wyłącz”. Nie są automatyczną zamianą transkrypcji.</p><div class="field"><label for="whisper-language">Język rozpoznawania</label><select name="whisper_language" id="whisper-language">${languageOptions(s.whisper_language||'pl',true)}</select><small>Wykrywanie automatyczne może pomylić język krótkiego polecenia.</small></div><div class="field"><label for="whisper-model">Model Whispera</label><select name="whisper_model" id="whisper-model">${(state.voice_catalog.whisper_models||['tiny','base','small','medium'].map(id=>({id,installed:id===s.whisper_model}))).map(m=>uiH`<option value="${m.id}" ${(s.whisper_model||'base')===m.id?'selected':''}>${m.id}${m.installed?uiT(' · zainstalowany'):''}</option>`).join('')}</select><small>Dotyczy wybranego głośnika lub ustawień wspólnych. Zmiana modelu ładuje go przy kolejnym pytaniu.</small></div><div class="field"><label for="whisper-beam">Dokładność dekodowania</label><select name="whisper_beam_size" id="whisper-beam">${[1,3,5].map(n=>uiH`<option value="${n}" ${(s.whisper_beam_size||3)===n?'selected':''}>${n} · ${n===1?uiT('najszybciej'):n===3?uiT('zrównoważona'):uiT('dokładniej')}</option>`).join('')}</select></div><div class="field"><label for="whisper-prompt">Podpowiedź rozpoznawania mowy</label><textarea id="whisper-prompt" name="whisper_prompt" maxlength="2000" rows="10" required>${esc(s.whisper_prompt)}</textarea><small>Maksymalnie 2000 znaków. Długa podpowiedź może wydłużać rozpoznawanie.</small></div><div class="save-row"><span id="whisper-job" role="status"></span><button class="button secondary" id="whisper-download" type="button">Pobierz model</button><button id="whisper-save" class="button primary">Zapisz słownik</button></div></form><form id="piper-form" class="card form-card"><h2>Głos Pipera</h2><p class="muted">Pobierz głos raz, posłuchaj próbki i wybierz go dla Mini. Synteza pozostaje lokalna.</p><div class="field"><label for="speech-language">Język odpowiedzi asystenta</label><select id="speech-language" name="speech_language">${languageOptions(s.speech_language||'pl')}</select><small>Określa język odpowiedzi AI i dobór bazowych instrukcji. Wybierz pasujący głos Pipera. Działa niezależnie od Whispera i języka panelu.</small></div><div class="field"><label for="piper-voice">Głos</label><select id="piper-voice" name="piper_voice">${c.filter(v=>v.language===(s.speech_language||'pl')).map(v=>uiH`<option value="${esc(v.id)}" ${s.piper_voice===v.id?'selected':''}>${esc(voiceLabel(v))}</option>`).join('')}</select><small><a id="voice-license" class="text-button" target="_blank" rel="noopener">Informacje o modelu i licencji ↗</a></small></div><div class="field"><label for="piper-speed">Tempo mówienia</label><select id="piper-speed" name="piper_speed">${[.7,.85,1,1.15,1.3,1.4].map(n=>uiH`<option value="${n}" ${Math.abs(s.piper_speed-n)<.001?'selected':''}>${n.toLocaleString(window.SpoofoogleI18n.locale)}× ${n===1?uiT('— normalne'):''}</option>`).join('')}</select></div><details><summary>Zaawansowane: wysyłanie odpowiedzi głosowej</summary><div class="field"><label for="speech-delivery-mode">Sposób wysyłania mowy</label><select id="speech-delivery-mode" name="speech_delivery_mode">${[["buffered",uiT("Standardowo — całe audio")],["streamed",uiT("Strumieniowo — eksperymentalnie")]].map(([value,label])=>uiH`<option value="${value}" ${(s.speech_delivery_mode||"buffered")===value?"selected":""}>${label}</option>`).join("")}</select><small>Strumieniowanie wysyła zdania podczas syntezy Pipera. Wymaga sprawdzenia na danym firmware; nie przyspiesza generowania tekstu AI. Zmień z powrotem na Standardowo, jeśli odpowiedź jest niepełna lub przerywana.</small></div></details><div class="voice-actions"><button class="button secondary" type="button" id="voice-download">${icon('speaker')} Pobierz głos</button><button class="button secondary" type="button" id="voice-preview">${icon('wave')} Posłuchaj próbki</button></div><p id="voice-job" class="muted speech-note" role="status"></p><audio id="voice-sample" controls hidden></audio><div class="save-row"><span>Pierwsza odpowiedź po zmianie może trwać dłużej</span><button id="voice-save" class="button primary">Używaj tego głosu</button></div></form></div>${typeof s.speech_end_silence==='number'?uiH`<div class="settings-grid listening-grid"><form id="listening-form" class="card form-card"><h2>Kiedy kończyć nasłuch?</h2><p class="muted">Krótsza pauza przyspiesza odpowiedź, ale może ucinać zdanie wypowiadane z przerwami.</p><div class="field"><label for="speech-endpoint-mode">Kończenie wypowiedzi przy dźwiękach w tle</label><select id="speech-endpoint-mode" name="speech_endpoint_mode">${[["vad",uiT("Standardowe")],["observe",uiT("Standardowe z obserwacją tła")],["hybrid",uiT("Eksperymentalne — głos i poziom tła")]].map(([value,label])=>uiH`<option value="${value}" ${(s.speech_endpoint_mode||"observe")===value?"selected":""}>${label}</option>`).join("")}</select><small>Obserwacja tła nie skraca nasłuchu. Tryb eksperymentalny może szybciej zakończyć komendę przy TV, ale wymaga sprawdzenia z Twoim głosem.</small></div><div class="field"><label for="end-silence">Cisza po wypowiedzi (sekundy)</label><input id="end-silence" name="speech_end_silence" type="number" min="0.35" max="1.2" step="0.05" value="${s.speech_end_silence}" required><small>Domyślnie 0,5 s. Zwiększ, jeśli robisz pauzy w środku zdania.</small></div><div class="field"><label for="followup-wait">Czekanie na kolejną wypowiedź (sekundy)</label><input id="followup-wait" name="followup_idle_seconds" type="number" min="2" max="10" step="0.5" value="${s.followup_idle_seconds}" required><small>Domyślnie 4 s. Dotyczy ciszy w kontynuacji, a nie aktywnej mowy.</small></div><div class="save-row"><span>Bez restartu</span><button class="button primary">Zapisz czasy</button></div></form></div>`:''}${voiceCommandsForm()}<section class="card form-card rooms-section"><div class="card-heading compact-heading"><div><h2>Pomieszczenia w Home Assistant · wspólne dla domu</h2><p>Dodawaj pomieszczenia, zmieniaj ich nazwy i aliasy w HA. Zmiana nazwy zachowuje identyfikator pokoju oraz przypisane urządzenia.</p></div><button class="button secondary" type="button" id="areas-refresh">${icon('refresh')} Odśwież</button></div><div id="ha-areas">${areaForms()}</div></section><details class="card form-card advanced-rooms"><summary>Kontekst pokoi dla AI · zaawansowane</summary><p class="muted">To wcześniejsze mapowanie nazw pokoi z katalogu HA na rdzenie słów w wypowiedzi. Pomaga Codexowi wybrać kontekst; nie zastępuje aliasów w HA ani nie zmienia samej transkrypcji.</p><form id="ai-rooms-form"><div class="field"><label for="ai-room-aliases">Nazwa pokoju HA: rdzeń lub alias, kolejny alias</label><textarea id="ai-room-aliases" name="room_aliases" rows="8">${esc(Object.entries(s.room_aliases).map(([key,words])=>key+': '+words.join(', ')).join('\n'))}</textarea><small>„gabinec” pasuje do „gabinecie”, a „biur” do „biuro” i „biurze”. Każdy pokój w osobnej linii.</small></div><div class="save-row"><span>Wpływa na kontekst AI</span><button class="button primary">Zapisz mapowanie AI</button></div></form></details>`;}

function areaForms(){if(state?.ai_backend?.mcp_configured===false)return mcpConnectionNotice();if(areasLoading)return window.SpoofoogleI18n.htmlString('<div class="empty">Odczytuję aliasy pomieszczeń z HA…</div>');if(!areaState)return window.SpoofoogleI18n.htmlString('<div class="empty">Kliknij „Odśwież”, aby pobrać aliasy z Home Assistant.</div>');if(areaState.error)return uiH`<div class="empty">${esc(uiT(areaState.error))}</div>`;return uiH`<form id="ha-area-create" data-area-create class="area-form"><label for="new-area-name">Nowe pomieszczenie w HA</label><div class="area-input"><input id="new-area-name" name="name" maxlength="80" required placeholder="np. Pokój gościnny"><button class="button secondary">Dodaj pokój</button></div></form><div class="area-grid">${areaState.areas.map((a,i)=>uiH`<form id="ha-area-${i}" class="area-form" data-area="${esc(a.id)}"><label for="ha-area-aliases-${i}">${esc(a.name)} <span class="subtle-label">${esc(a.id)}</span></label><button type="button" class="button secondary" data-rename-area="${esc(a.id)}">Zmień nazwę pokoju</button><div class="area-input"><input id="ha-area-aliases-${i}" name="aliases" value="${esc(a.aliases.join(', '))}" maxlength="2000" placeholder="np. gabinet, gabinecie, biuro, biurze"><button class="button secondary">Zapisz w HA</button></div></form>`).join('')}</div>`;}

async function loadAreas(){if(areasLoading)return;areasLoading=true;const container=$('#ha-areas');if(container)container.innerHTML=areaForms();try{areaState=await api('/api/areas');}catch(error){areaState={error:error.message};}finally{areasLoading=false;if($('#ha-areas'))$('#ha-areas').innerHTML=areaForms();if(page==='speech'||page==='setup')render({background:true});}}

async function saveArea(form,values){const current=areaState?.areas?.find(a=>a.id===form.dataset.area);if(!current)return;const aliases=values.get('aliases').split(',').map(x=>x.trim()).filter(Boolean),button=form.querySelector('button');button.disabled=true;try{const result=await api('/api/areas',{id:current.id,aliases,expected_aliases:current.aliases});Object.assign(current,result.area);dirtyForms.delete(form.id);dirty=dirtyForms.size>0;toast(result.changed?uiT('Aliasy zapisane i odczytane ponownie z HA.'):uiT('Aliasy są już takie same w HA.'));}catch(error){toast(error.message);}finally{if(button.isConnected)button.disabled=false;}}

function updateSpeechStatus(){updateWhisperStatus();const select=$('#piper-voice');if(!select||!state)return;const voices=state.voice_catalog.voices;for(const option of select.options){const v=voices.find(v=>v.id===option.value);if(v)setStableText(option,voiceLabel(v));}const selected=voices.find(v=>v.id===select.value),job=state.voice_catalog.download;const downloading=job.status==='downloading';$('#voice-download').disabled=!selected||selected.installed||downloading;$('#voice-preview').disabled=!selected?.installed||previewBusy;$('#voice-save').disabled=!selected?.installed;$('#voice-license').href=selected?.model_card_url||'#';setStableText($('#voice-job'),downloading?uiT('Pobieranie i sprawdzanie głosu ')+job.voice_id+'…':job.status==='error'?uiT(job.message):selected?.installed?uiT('Głos jest gotowy. Próbka odtwarza się w przeglądarce, nie na Mini.'):uiT('Najpierw pobierz wybrany głos. Pobranie nie zmienia aktualnego głosu Mini.'));}
$('#main').addEventListener('click',async e=>{if(e.target.closest('#areas-refresh')){await loadAreas();return;}if(e.target.closest('#whisper-download')){try{await api('/api/whisper/download',{model:$('#whisper-model').value});toast(uiT('Pobieranie modelu rozpoczęte.'));await refresh();}catch(error){toast(error.message);}return;}if(e.target.closest('#voice-download')){try{await api('/api/voices/download',{voice_id:$('#piper-voice').value});toast(uiT('Pobieranie rozpoczęte. Mini nadal używa poprzedniego głosu.'));await refresh();}catch(error){toast(error.message);}return;}if(e.target.closest('#voice-preview')){previewBusy=true;updateSpeechStatus();try{const response=await fetch('/api/voices/preview',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Mini-Panel':'1'},body:JSON.stringify({voice_id:$('#piper-voice').value,speed:Number($('#piper-speed').value)}),signal:AbortSignal.timeout(30000)});if(!response.ok){const error=await response.json();throw Error(error.error||uiT('Nie udało się przygotować próbki.'));}const blob=await response.blob();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(blob);const audio=$('#voice-sample');if(!audio)return;audio.src=previewUrl;audio.hidden=false;audio.onended=()=>render();try{await audio.play();}catch(playError){if(playError.name!=='AbortError')toast(uiT('Próbka jest gotowa. Użyj przycisku odtwarzania.'));}}catch(error){toast(error.message);}finally{previewBusy=false;updateSpeechStatus();}}});

function timerVoiceExamples(){
 const profile=state.settings.voice_commands||{},base=profile.base_language||(state.settings.speech.whisper_language==='pl'?'pl':'en');
 const phrases=profile.phrases||profile.defaults||{},units=profile.units?.seconds||profile.default_units?.seconds||[];
 const unit=units.find(value=>value===(base==='pl'?'sekund':'seconds'))||units[0];
 const create=(phrases.timer_create||[]).find(value=>value.includes('{duration}'));
 const stop=[...(phrases.timer_stop||[]),...(phrases.timer_silence||[]),...(phrases.timer_cancel||[])].find(value=>!value.includes('{'));
 return {language:profile.language||state.settings.speech.whisper_language||base,create:create&&unit?create.replaceAll('{duration}','5 '+unit).replaceAll('{name}','Test'):null,stop};
}
function timerControls(){
 if(selectedSpeaker==='all')return uiH`<section class="card form-card"><h2>Dźwięk timera</h2><p>Wybierz głośnik, aby zobaczyć dostępne sterowanie i sposób testowania timera.</p></section>`;
 if(!state.timers_enabled)return uiH`<section class="card form-card"><h2>Dźwięk timera</h2><p>Obsługa timerów jest wyłączona dla tego głośnika.</p></section>`;
 if(!state.timer_panel_create){
  const example=timerVoiceExamples(),code=example.language,language=code==='pl'?uiT('polski'):code==='en'?uiT('angielski'):code==='auto'?uiT('automatyczny'):state.voice_catalog?.languages?.[code]||code;
  return uiH`<section class="card form-card"><h2>Dźwięk timera</h2><p class="muted">Ten głośnik używa natywnych timerów. Test dzwonka uruchomisz głosem; panel nie wysyła tych poleceń poza rozmową.</p><p class="muted voice-example-language">Język rozpoznawania: <strong>${esc(language)} (${esc(code.toUpperCase())})</strong>. Komendy poniżej pochodzą z ustawień tego głośnika.</p>${example.create?uiH`<ol class="native-timer-guide"><li>Obudź wybrany głośnik i powiedz: <strong data-voice-command-example>„${esc(example.create)}”</strong>.</li><li>Po pięciu sekundach sprawdź, czy słychać dzwonek.</li>${example.stop?uiH`<li>Aby go zatrzymać, powiedz przy tym głośniku: <strong data-voice-command-example>„${esc(example.stop)}”</strong>.</li>`:''}</ol>`:uiH`<p>Brakuje komendy ustawiania timera lub jednostki sekund. Uzupełnij je w Mowa i pokoje → Komendy lokalne.</p>`}<a class="text-button" href="#speech">Ustawienia komend głosowych ↗</a></section>`;
 }
 const active=(state.timers||[]).some(timer=>['pending','ringing','cancel_requested'].includes(timer.state));
 return uiH`<div class="settings-grid"><form id="timer-form" class="card form-card"><h2>Nowy timer</h2><div class="field"><label for="timer-name">Nazwa (opcjonalnie)</label><input id="timer-name" name="name" maxlength="60" placeholder="np. makaron"></div><div class="field"><label for="timer-seconds">Czas w sekundach</label><input id="timer-seconds" name="seconds" type="number" min="1" max="86400" value="300" required></div><button class="button primary">Ustaw timer</button></form><section class="card form-card"><h2>Dźwięk timera</h2><div class="voice-actions"><button class="button secondary" data-timer-action="test" ${active?'disabled':''}>Test dzwonka · 3 s</button><button class="button secondary" data-timer-action="silence">Wycisz dzwonek</button></div>${active?uiH`<p class="muted">Zakończ aktywne timery, aby przetestować dzwonek.</p>`:''}</section></div>`;
}
function timersPage(){const timers=state.timers||[],labels={pending:uiT('Odlicza'),ringing:uiT('Dzwoni'),completed:uiT('Zakończony'),cancel_requested:uiT('Wysłano wyłączenie · brak potwierdzenia'),cancelled:uiT('Anulowany'),silenced:uiT('Wyciszony'),missed:uiT('Termin pominięty'),interrupted:uiT('Przerwany restartem'),failed:uiT('Błąd odtwarzania')};return title(uiT('Czas pod kontrolą.'),uiT('Timery i historia wybranego głośnika. W widoku całego domu każdy wpis wskazuje właściciela.'))+timerControls()+uiH`<section class="card table-card"><div class="card-heading"><h2>Timery i historia</h2>${tag(selectedSpeaker==='all'?uiT('Widok wszystkich głośników'):state.timers_enabled?uiT('Włączone'):uiT('Timery nieaktywne'),selectedSpeaker!=='all'&&state.timers_enabled?'green':'neutral')}</div><div class="table-wrap"><table><thead><tr><th>Timer i głośnik</th><th>Termin</th><th>Stan</th><th>Pozostało</th><th></th></tr></thead><tbody>${timers.map(t=>uiH`<tr><td>${esc(t.name)}<br><span class="subtle-label">${esc(t.device_name)}</span></td><td>${date(t.due)}</td><td>${tag(labels[t.state]||t.state,t.state==='ringing'?'amber':t.state==='failed'?'red':'neutral')}</td><td>${t.state==='pending'?Math.max(0,Math.ceil(t.due-state.timestamp))+' s':'—'}</td><td>${t.backend!=='native'&&['pending','ringing'].includes(t.state)?uiH`<button class="button secondary" data-timer-action="cancel" data-timer-id="${esc(t.id)}" data-timer-speaker="${esc(t.speaker_id)}">Anuluj</button>`:''}</td></tr>`).join('')}</tbody></table>${timers.length?'':window.SpoofoogleI18n.htmlString('<div class="empty">Brak timerów dla tego wyboru. Ustaw pierwszy głosem na właściwym głośniku.</div>')}</div></section>`;}
$('#main').addEventListener('click',async e=>{const b=e.target.closest('[data-timer-action]');if(!b)return;b.disabled=true;try{await api('/api/timers',{action:b.dataset.timerAction,...(b.dataset.timerId?{id:b.dataset.timerId,speaker_id:b.dataset.timerSpeaker}:{})});await refresh();toast(uiT('Zapisano działanie timera.'));}catch(error){toast(error.message);}finally{if(b.isConnected)b.disabled=false;}});
$('#main').addEventListener('submit',async e=>{if(e.target.id!=='timer-form')return;e.preventDefault();const f=e.target,v=new FormData(f),b=f.querySelector('button');b.disabled=true;try{await api('/api/timers',{action:'create',seconds:Number(v.get('seconds')),name:v.get('name')});dirtyForms.delete(f.id);dirty=dirtyForms.size>0;await refresh();toast(uiT('Timer ustawiony.'));}catch(error){toast(error.message);}finally{if(b.isConnected)b.disabled=false;}});

$('#main').addEventListener('click',async e=>{const b=e.target.closest('[data-inherit]');if(!b)return;if(dirty){toast(uiT('Najpierw zapisz zmiany formularza.'));return;}b.disabled=true;savingSettings=true;$('#main').inert=true;try{await saveConfiguration({inherit:true},state.settings.revision);render();toast(uiT('Backend potwierdził przywrócenie ustawień domyślnych.'));}catch(error){toast(error.message);}finally{savingSettings=false;$('#main').inert=false;if(b.isConnected)b.disabled=false;}});

function assistantIdentityForm(){
 const a=state.settings.agent||{};
 return uiH`<form id="assistant-identity-form" class="card form-card"><h2>Tożsamość asystenta</h2><div class="settings-grid"><div class="field"><label for="assistant-name">Nazwa asystenta</label><input id="assistant-name" name="assistant_name" value="${esc(a.assistant_name||'Spoofoogle')}" maxlength="60" required></div><div class="field"><label for="assistant-gender">Forma wypowiedzi modelu</label><select id="assistant-gender" name="grammatical_gender">${[['neutral',uiT('Neutralna')],['feminine',uiT('Żeńska')],['masculine',uiT('Męska')]].map(([key,label])=>uiH`<option value="${key}" ${(a.grammatical_gender||'neutral')===key?'selected':''}>${label}</option>`).join('')}</select><small>Dotyczy sposobu mówienia o sobie. Głos Pipera wybierasz osobno.</small></div></div><div class="save-row"><button class="button primary">Zapisz tożsamość</button></div></form>`;
}

function instructionEditorForm(){
 const m=state.settings.instruction_editor||{language:state.settings.speech?.speech_language||'en',factory_language:'en',source:'factory',text:state.settings.system_instructions||'',factory_text:state.settings.system_instructions||''},all=selectedSpeaker==='all';
 const source=m.source==='factory'?uiT('Fabryczne'):m.source==='custom'?uiT('Własna wersja'):uiT('Z pliku instalacji');
 const language=m.source==='factory'&&m.factory_language!==m.language?m.factory_language.toUpperCase()+' · '+uiT('Język odpowiedzi:')+' '+m.language.toUpperCase():m.language.toUpperCase();
 return uiH`<form id="instruction-editor-form" class="card form-card" data-instruction-language="${esc(m.language)}"><h2>Instrukcje asystenta</h2><p class="muted">${source} · ${esc(language)}</p><p class="muted">Instrukcje dobieramy według języka odpowiedzi asystenta, niezależnie od Whispera. Możesz zapisać własną wersję lub przywrócić fabryczną.</p><div class="field"><label for="house-default-instructions">Bazowe instrukcje asystenta</label><textarea id="house-default-instructions" name="base_instructions" readonly rows="8" maxlength="16000">${esc(m.text)}</textarea><small>Nazwa, język, jednostki i czas są dołączane automatycznie z ustawień. Pełny wynik zobaczysz w rzeczywistym kontekście backendu.</small></div>${all?uiH`<div class="save-row"><button type="button" class="button secondary" data-instruction-edit>Odblokuj edycję</button><button type="button" class="button secondary" data-instruction-reset>Przywróć fabryczne</button><button type="button" class="button secondary" data-instruction-cancel hidden>Anuluj</button><button class="button primary" data-instruction-save hidden>Zapisz instrukcje</button></div>`:uiH`<p class="muted">Aby zmienić wspólne instrukcje, wybierz Wszystkie głośniki.</p>`}</form>`;
}
function instructionEditing(form,editing){
 form.querySelector('textarea').readOnly=!editing;
 form.querySelector('[data-instruction-edit]').hidden=editing;
 form.querySelector('[data-instruction-save]').hidden=!editing;
 form.querySelector('[data-instruction-cancel]').hidden=!editing;
}
$('#main').addEventListener('click',e=>{
 const button=e.target.closest('[data-instruction-edit],[data-instruction-reset],[data-instruction-cancel]');if(!button)return;
 const form=button.closest('form'),field=form.querySelector('textarea'),m=state.settings.instruction_editor||{text:state.settings.system_instructions||'',factory_text:state.settings.system_instructions||''};
 if(button.hasAttribute('data-instruction-cancel')){
  field.value=m.text;delete form.dataset.instructionRestore;instructionEditing(form,false);dirtyForms.delete(form.id);dirty=dirtyForms.size>0;render();return;
 }
 instructionEditing(form,true);
 if(button.hasAttribute('data-instruction-reset')){field.value=m.factory_text;form.dataset.instructionRestore='true';}
 form.dispatchEvent(new Event('input',{bubbles:true}));field.focus();
});
$('#main').addEventListener('input',e=>{if(e.target.id==='house-default-instructions')delete e.target.closest('form').dataset.instructionRestore;});

function contextForms(){const c=state.settings.context||{shared:'',speaker:''};const all=selectedSpeaker==='all';return uiH`${assistantIdentityForm()}${instructionEditorForm()}<form class="card form-card" id="house-context-form"><h2>Kontekst domu</h2><p class="muted">Wspólne instrukcje i informacje dla wszystkich głośników. ${all?uiT('Zmiany otrzyma każdy głośnik.'):uiT('Zmienisz je po wybraniu Wszystkie głośniki.')}</p><p class="muted">Informacje o domu uzupełniają instrukcje asystenta widoczne wyżej. To pole jest opcjonalne.</p><div class="field"><label for="house-context">Dodatkowe informacje o domu</label><textarea id="house-context" name="shared" rows="7" maxlength="6000" ${all?'':'readonly'}>${esc(c.shared)}</textarea><small>Opcjonalne. Do 6000 znaków. Zapis dotyczy dodatkowych informacji o domu.</small></div>${all?window.SpoofoogleI18n.htmlString('<div class="save-row"><span>Dotyczy całego domu</span><button class="button primary">Zapisz kontekst domu</button></div>'):''}</form>${all?window.SpoofoogleI18n.htmlString('<section class="card form-card"><h2>Kontekst urządzenia</h2><p class="muted">Wybierz głośnik, aby dodać jego własne wskazówki. Agent otrzyma je razem ze wspólnym kontekstem domu i automatycznym przypisaniem pokoju HA.</p></section>'):uiH`<form class="card form-card" id="speaker-context-form"><h2>Kontekst tego głośnika</h2><p class="muted">${esc(state.selected_speaker?.name)} · ${esc(state.settings.device.room||uiT('Pokój nieprzypisany'))}. Pokój i identyfikatory HA są dołączane automatycznie. Poniższe informacje uzupełniają kontekst domu.</p><div class="field"><label for="speaker-context">Dodatkowe wskazówki</label><textarea id="speaker-context" name="speaker" rows="7" maxlength="3000">${esc(c.speaker)}</textarea><small>Do 3000 znaków. Inne urządzenia nie otrzymają tego tekstu. Historia rozmowy również pozostaje osobna.</small></div><div class="save-row"><span>Dotyczy tego głośnika</span><button class="button primary">Zapisz kontekst głośnika</button></div></form>`}${effectiveContextView()}`;}

function configurationBanner(){if(dirty)return uiH`<div class="info-banner configuration-status" data-config-state="unsaved">${icon('info')}<div><strong>Niezapisane zmiany</strong><br>Formularz zawiera zmiany lokalne. Backend korzysta z ostatniej potwierdzonej konfiguracji.<br><small>Wersja backendu: ${esc(state.settings.revision?.slice(0,12)||uiT('brak'))}</small></div></div>`;const r=state.settings.runtime||{state:'unconfirmed',message:uiT('Backend nie udostępnia potwierdzenia konfiguracji. Wymagana aktualizacja.')};return uiH`<div class="info-banner configuration-status" data-config-state="${esc(r.state)}">${icon(r.state==='ready'?'check':'info')}<div><strong>${({ready:uiT('Konfiguracja odczytana przez proces'),defaults:uiT('Wspólne wartości domyślne'),pending:uiT('Oczekiwanie na proces'),restart_required:uiT('Wymagane przeładowanie'),unconfirmed:uiT('Konfiguracja bez potwierdzenia procesu'),error:uiT('Błąd odczytu konfiguracji')})[r.state]||uiT('Status konfiguracji')}</strong><br>${esc(uiT(r.message))}<br><small>Wersja konfiguracji: ${esc(state.settings.revision?.slice(0,12)||uiT('brak'))}</small></div></div>`;}

async function saveConfiguration(data,revision){if(!revision||!state.settings.revision)throw Error(uiT('Backend wymaga aktualizacji przed zapisem. Nie wysłano zmian.'));const scope=selectedSpeaker;stateEpoch++;const response=await api('/api/settings',{...data,speaker_id:scope,...(revision?{expected_revision:revision}:{})});const value=response.settings;if(!value||value.scope!==scope||!value.revision)throw Error(uiT('Backend nie potwierdził pełnego odczytu ustawień. Odśwież panel.'));if(selectedSpeaker===scope)state.settings=value;return value;}

function effectiveContextView(){const s=state.settings;return uiH`<section class="card form-card context-effective"><h2>Rzeczywisty kontekst backendu</h2><p class="muted">Powyższe pola zawierają dodatkową wiedzę. Poniżej są automatyczne dane urządzenia i pełne instrukcje systemowe. Wersja i potwierdzenie procesu są widoczne nad zakładką. Historia rozmowy i bieżące wyniki narzędzi są dołączane dopiero podczas pytania.</p>${selectedSpeaker==='all'?'':uiH`<div class="field"><label for="automatic-context">Automatyczny kontekst urządzenia · tylko do odczytu</label><textarea id="automatic-context" readonly rows="7">${esc(JSON.stringify(s.automatic_context||{},null,2))}</textarea></div>`}<details><summary>Pełne instrukcje systemowe z backendu</summary><textarea id="system-instructions" readonly rows="14" aria-label="Instrukcje systemowe">${esc(s.system_instructions||uiT('Brak pliku instrukcji w backendzie.'))}</textarea></details></section>`;}

function updateConfigurationStatus(){const banner=$('#main .configuration-status');if(banner&&state){const template=document.createElement('template');template.innerHTML=configurationBanner();patchNode(banner,template.content.firstElementChild);}}

function environmentForm(){const e=state.environment||{},c=e.configuration||{},legacy=!!c.mini_ip;return uiH`<form class="card form-card environment-form" id="environment-form"><h2>Środowisko instalacji</h2><p class="muted">Wspólna sieć dla skanera i adapterów Gen1/Gen2. Ustawienia dotyczą całej instalacji, niezależnie od wyboru głośnika. Zmiana interfejsu, adresów lub routera wymaga zatrzymania obsługi. Zapis bez zmian i zmiana nazw panelu są dostępne podczas działania.</p><div class="settings-grid">${[['interface',uiT('Interfejs sieciowy')],['local_ip',uiT('Adres IPv4 serwera')],['subnet',uiT('Podsieć z prefiksem, np. 10.20.0.0/24')],['router_ip',uiT('Adres routera')],['router_mac',uiT('MAC routera')]].map(([key,label])=>uiH`<div class="field"><label for="environment-${key}">${label}</label><input id="environment-${key}" name="${key}" value="${esc(c[key]||'')}" required></div>`).join('')}<div class="field"><label for="environment-hosts">Dodatkowe nazwy panelu, rozdzielone przecinkiem</label><input id="environment-hosts" name="panel_hosts" value="${esc((c.panel_hosts||[]).join(', '))}"></div></div><p class="muted">${esc(e.installation?.service_user||uiT('Użytkownik zostanie wybrany przez instalator'))} · ${esc(e.installation?.project_directory||uiT('Katalog zostanie wybrany przez instalator'))}</p><div class="save-row"><button class="button secondary" type="button" data-detect-environment>Wykryj parametry</button><button class="button primary">Zapisz środowisko</button></div></form>`;}
$('#main').addEventListener('click',async e=>{const b=e.target.closest('[data-detect-environment]');if(!b)return;b.disabled=true;try{const result=await api('/api/environment/detect');for(const [key,value] of Object.entries(result.configuration)){const el=$('#environment-form').elements.namedItem(key);if(el)el.value=value;}dirtyForms.add('environment-form');dirty=true;updateConfigurationStatus();toast(uiT('Wykryto parametry. Sprawdź i zapisz formularz.'));}catch(error){toast(error.message);}finally{if(b.isConnected)b.disabled=false;}});
$('#main').addEventListener('submit',async e=>{if(e.target.id!=='environment-form')return;e.preventDefault();const f=e.target,v=new FormData(f),button=f.querySelector('button:not([type="button"])');button.disabled=true;f.inert=true;savingSettings=true;stateEpoch++;try{const configuration=Object.fromEntries(['interface','local_ip','subnet','router_ip','router_mac'].map(k=>[k,String(v.get(k)).trim()]));configuration.panel_hosts=String(v.get('panel_hosts')||'').split(',').map(s=>s.trim()).filter(Boolean);const result=await api('/api/environment',{configuration,expected_revision:f.dataset.environmentRevision});state.environment=result.environment;dirtyForms.delete(f.id);dirty=dirtyForms.size>0;render();toast(result.environment.changed===false?uiT('Środowisko bez zmian.'):uiT('Backend potwierdził zapis środowiska.'));}catch(error){toast(error.message);}finally{savingSettings=false;if(f.isConnected)f.inert=false;if(button.isConnected)button.disabled=false;}});

let roomEditor=null,roomLoadEpoch=0;

async function openSpeakerRoom(id){
 if(deviceBusy!==null)return;
 if(dirty){toast(uiT('Najpierw zapisz zmiany formularza.'));return;}
 const d=state.speakers.find(s=>s.speaker_id===id);if(!d)return;
 if(state.ai_backend?.mcp_configured===false){$('#detail-content').innerHTML=mcpConnectionNotice();if(!$('#detail-dialog').open)$('#detail-dialog').showModal();return;}
 const epoch=++roomLoadEpoch;roomEditor=null;
 $('#detail-content').innerHTML=uiH`<h2>${esc(d.name)} · pokój HA</h2><p>Odczytuję aktualne przypisanie i pomieszczenia…</p>`;
 if(!$('#detail-dialog').open)$('#detail-dialog').showModal();
 try{
  if(!d.profile_ready){deviceBusy=id;await api('/api/speakers/control',{speaker_id:id,action:'check'});}
  const data=await api('/api/speakers/room?speaker_id='+encodeURIComponent(id));
  if(epoch!==roomLoadEpoch||!$('#detail-dialog').open)return;
  roomEditor=data;
  $('#detail-content').innerHTML=uiH`<h2>${esc(d.name)} · pokój HA</h2><p>Przypisanie jest zapisywane w Home Assistant i używane jako pokój domyślny poleceń tego głośnika. Kilka głośników może należeć do jednego pokoju.</p>${data.message?uiH`<p class="info-banner">${esc(uiT(data.message))}</p>`:''}<form id="speaker-room-form"><div class="field"><label for="speaker-room-select">Pomieszczenie</label><select id="speaker-room-select" name="area_id" required ${data.can_save?'':'disabled'}><option value="" ${!data.area_id?'selected':''}>Wybierz pokój</option>${data.areas.map(a=>uiH`<option value="${esc(a.id)}" ${a.id===data.area_id?'selected':''}>${esc(a.name)} (${esc(a.id)})</option>`).join('')}</select></div><p class="muted">Lista pochodzi z HA. Nowe pokoje, nazwy i aliasy skonfigurujesz w zakładce Mowa i pokoje. Zmiana pokoju zachowuje własne ustawienia, kontekst i timery głośnika.</p><p id="room-save-error" role="alert"></p><button class="button primary" ${data.can_save&&data.areas.length?'':'disabled'}>Zapisz pokój w HA</button></form>`;
 }catch(error){if(epoch===roomLoadEpoch&&$('#detail-dialog').open)$('#detail-content').innerHTML=uiH`<h2>Nie udało się odczytać pokoju</h2><p role="alert">${esc(uiT(error.message))}</p><button class="button secondary" data-retry-room="${esc(id)}">Spróbuj ponownie</button>`;}
 finally{deviceBusy=null;}
}
$('#detail-content').addEventListener('click',e=>{if(e.target.closest('[data-mcp-open]'))$('#detail-dialog').close();const retry=e.target.closest('[data-retry-room]');if(retry)openSpeakerRoom(retry.dataset.retryRoom);});
$('#detail-content').addEventListener('submit',async e=>{
 if(e.target.id!=='speaker-room-form')return;e.preventDefault();
 if(!roomEditor||deviceBusy!==null)return;
 const f=e.target,data=roomEditor,button=f.querySelector('button');
 const area_id=new FormData(f).get('area_id');
 deviceBusy=data.speaker_id;savingSettings=true;stateEpoch++;f.inert=true;button.disabled=true;
 try{await api('/api/speakers/room',{speaker_id:data.speaker_id,area_id,expected:data.expected});
  roomEditor=null;$('#detail-dialog').close();toast(uiT('Pokój potwierdzony w HA. Konfiguracja głośnika została zaktualizowana.'));
 }catch(error){$('#room-save-error').textContent=error.message+uiT(' Zamknij okno i otwórz je ponownie, aby sprawdzić aktualny stan.');}
 finally{deviceBusy=null;savingSettings=false;if(f.isConnected){f.inert=false;}await refresh();}
});

$('#main').addEventListener('submit',async e=>{
 if(!e.target.hasAttribute('data-area-create'))return;e.preventDefault();
 const f=e.target,b=f.querySelector('button');b.disabled=true;f.inert=true;
 try{const result=await api('/api/areas/name',{id:null,name:new FormData(f).get('name'),expected_name:null});areaState={areas:result.areas};dirtyForms.delete(f.id);dirty=dirtyForms.size>0;$('#ha-areas').innerHTML=areaForms();toast(uiT('Pokój utworzony i potwierdzony w HA. Możesz przypisać do niego głośniki.'));}
 catch(error){toast(error.message);}finally{if(f.isConnected){f.inert=false;b.disabled=false;}}
});
let areaRename=null;
$('#main').addEventListener('click',e=>{
 const b=e.target.closest('[data-rename-area]');if(!b)return;
 if(dirty){toast(uiT('Najpierw zapisz zmiany formularza.'));return;}
 const a=areaState?.areas?.find(a=>a.id===b.dataset.renameArea);if(!a)return;
 areaRename={...a};$('#detail-content').innerHTML=uiH`<h2>Nazwa pokoju w HA</h2><p>Zmiana dotyczy całego HA. Identyfikator ${esc(a.id)} i przypisania urządzeń zostaną zachowane.</p><form id="area-rename-form"><div class="field"><label for="area-rename-name">Nazwa</label><input id="area-rename-name" name="name" value="${esc(a.name)}" maxlength="80" required></div><p id="area-rename-error" role="alert"></p><button class="button primary">Zapisz nazwę w HA</button></form>`;$('#detail-dialog').showModal();
});
$('#detail-content').addEventListener('submit',async e=>{
 if(e.target.id!=='area-rename-form')return;e.preventDefault();
 const f=e.target,b=f.querySelector('button'),a=areaRename;if(!a)return;b.disabled=true;f.inert=true;
 try{const result=await api('/api/areas/name',{id:a.id,name:new FormData(f).get('name'),expected_name:a.name});areaState={areas:result.areas};$('#detail-dialog').close();if($('#ha-areas'))$('#ha-areas').innerHTML=areaForms();toast(uiT('Nazwa pokoju potwierdzona w HA.'));}
 catch(error){$('#area-rename-error').textContent=error.message;}finally{if(f.isConnected){f.inert=false;b.disabled=false;}}
});

function arbitrationSettings(){
 const a=state.arbitration;if(!a)return '';
 return uiH`<section class="card form-card arbitration-settings"><h2>Który głośnik odpowiada?</h2><p class="settings-scope-label">Wspólne dla całej instalacji</p><p>Gdy kilka głośników usłyszy to samo pytanie, aktywny wybór próbuje pozostawić jedną odpowiedź. Przy niepewnym wyniku więcej niż jeden głośnik może odpowiedzieć.</p><div class="voice-actions">${[['active',uiT('Aktywny wybór')],['shadow',uiT('Tylko obserwacja')],['off',uiT('Wyłącz wybór')]].map(([mode,label])=>uiH`<button class="button secondary" data-arbitration-mode="${mode}" aria-pressed="${mode===a.mode}" ${mode===a.mode?'disabled':''}>${label}</button>`).join('')}</div><p class="muted">Tryb wspólny dla wszystkich głośników. Zmiana działa dla kolejnych decyzji bez restartu usług.</p><p>${a.mode==='active'?uiT('Aktywny wybór'):a.mode==='shadow'?uiT('Tylko obserwacja'):uiT('Wybór głośnika wyłączony.')}</p><a class="text-button" href="#diagnostics">Pomiary wyboru głośnika ↗</a></section>`;
}
function arbitrationView(){
 const a=state.arbitration;if(!a)return '';
 const name=id=>state.speakers.find(s=>s.speaker_id===id)?.name||id||uiT('Brak pewnego wyboru');
 const number=v=>typeof v==='number'?v.toLocaleString(window.SpoofoogleI18n.locale,{maximumFractionDigits:2}):uiT('brak danych');
 const reasons={stable_speech_quality:uiT('stabilna przewaga w trzech oknach mowy'),incomplete_comparison:uiT('brak wyboru — konkurent wykrył mowę, ale próbka jest jeszcze niepełna'),single:uiT('pojedyncze zgłoszenie'),speech_quality:uiT('jakość mowy względem własnego tła'),ambiguous:uiT('wyniki zbyt podobne — bez zgadywania'),no_usable_speech:uiT('za mało mowy lub brak wiarygodnego tła'),no_speech:uiT('wcześniejszy algorytm: mowa poza oknem')};
 return uiH`<section class="card form-card"><h2>Który głośnik odpowiada?</h2><p class="muted">Porównanie głośników, które usłyszały to samo pytanie: wskazany do odpowiedzi, powód decyzji i pomiary mikrofonów. To nie jest wybór urządzenia do konfiguracji.</p><a class="text-button" href="#settings">Ustawienia wyboru głośnika ↗</a><details class="arbitration-details"><summary>Algorytm i ostatnie pomiary</summary><p class="muted">Tryb wspólny dla wszystkich głośników. Zmiana działa dla kolejnych decyzji bez restartu usług.</p><p>${a.mode==='active'?uiT('Aktywny wybór: potwierdzone przegrane sesje kończymy przed STT i wykonaniem polecenia. Niepewne przypadki przepuszczamy.'):a.mode==='shadow'?uiT('Tryb obserwacji: wszystkie głośniki nadal obsługują pytania. Nie wyciszamy pozostałych.'):uiT('Wybór głośnika wyłączony.')} Filtr podsłuchanych odpowiedzi w kontynuacji: ${a.echo_guard_enabled?uiT('włączony'):uiT('wyłączony')}. Okno zgłoszeń: ${a.window_ms} ms, dołączanie spóźnionych do ${a.late_window_ms||650} ms bez stałego czekania; docelowa próbka potwierdzonej mowy: ${a.speech_sample_ms||200} ms. Dodatkowe oczekiwanie wymuszone przed obsługą pytania: ${a.added_wait_ms} ms.</p><p class="muted">Porównujemy mowę z wcześniejszym tłem każdego mikrofonu, ciągłość i przesterowanie. Próbki od 100 ms uczestniczą w porównaniu. Krótsza próbka wymaga większej pewności wyboru, bez obniżania jej jakości. Bliski remis jest doprecyzowywany przez maksymalnie 250 ms podczas dalszego nasłuchu; wyraźna przewaga kończy wybór od razu. Dołączenie zgłoszenia po decyzji nie zmienia zwycięzcy i nie tworzy drugiego wyboru. Czekanie na dane odbywa się równolegle z nasłuchem, maksymalnie ${a.max_observation_ms||3000} ms od pierwszego audio. To wstępna ocena jakości, bez gwarancji odległości ani rozróżnienia dwóch osób. Bez nagrań i dodatkowego STT. Kontynuacje nie rozpoczynają nowego wyboru.</p>${a.error?uiH`<p role="status">${esc(uiT(a.error))}</p>`:''}${a.decisions.length?a.decisions.map(d=>uiH`<div class="transcript"><span class="subtle-label">${date(d.created)} · ${d.candidates.length} kandydatów · ${number(d.decision_ms)} ms od pierwszego audio${d.refinement_ms?uiT(' · doprecyzowanie ')+number(d.refinement_ms)+' ms':''}${typeof d.after_voice_ms==='number'?' · '+number(d.after_voice_ms)+uiT(' ms od pierwszego potwierdzenia mowy'):''}</span>${d.possible_buffered_match?window.SpoofoogleI18n.htmlString('<p role="status">Możliwa wspólna wypowiedź z próbą ')+date(d.possible_buffered_match.created)+window.SpoofoogleI18n.htmlString(' — zgodna oś zdekodowanego audio; korelacja czasowa bez potwierdzenia treści.</p>'):''}${d.algorithm_version<8?window.SpoofoogleI18n.htmlString('<p role="status">Wcześniejszy algorytm — pomiń przy ocenie obecnego wyboru.</p>'):''}<p>Proponowany głośnik: <strong>${esc(name(d.winner))}</strong> · ${esc(reasons[d.reason]||d.reason)}</p><small>${d.candidates.map(c=>uiText`${esc(name(c.speaker_id))}${c.late_arrival?uiT(' [dołączony po decyzji]'):''}: SNR ${number(c.snr_db)} dB, mowa ${number(c.voice_ms)} ms, ciągłość ${typeof c.continuity==='number'?Math.round(c.continuity*100)+'%':uiT('brak danych')}${typeof c.first_voice_ms==='number'?uiT(', VAD po ')+number(c.first_voice_ms)+' ms':''}${typeof c.sample_confidence==='number'?uiT(', kompletność ')+Math.round(c.sample_confidence*100)+'%':''}${c.capture?uiT(', koniec: ')+esc(c.capture.reason)+uiT(', przerwa audio ')+number(c.capture.transport_gap_ms)+uiT(' ms, zdekodowano ')+number(c.capture.decoded_ms)+' ms':''}`).join(' · ')}</small></div>`).join(''):window.SpoofoogleI18n.htmlString('<div class="empty">Brak pomiarów z ostatnich 10 minut. Po aktualizacji uruchom ponownie obsługę głośników i wykonaj próby.</div>')}</details></section>`;
}

$('#main').addEventListener('click',async e=>{
 const b=e.target.closest('[data-arbitration-mode]');if(!b)return;
 if(dirty||savingSettings){toast(uiT('Najpierw zakończ zapis formularza.'));return;}
 const expected_mode=state.arbitration.mode;savingSettings=true;stateEpoch++;b.disabled=true;
 try{const result=await api('/api/arbitration',{mode:b.dataset.arbitrationMode,expected_mode});state.arbitration.mode=result.mode;render();toast(uiT('Backend potwierdził tryb wyboru głośnika.'));}
 catch(error){toast(error.message);}finally{savingSettings=false;if(b.isConnected)b.disabled=false;await refresh();}
});

let accountUsageCache={},accountUsageBusy=new Set();
function aiAccountUsage(){const provider=$('#ai-provider')?.value||state.ai_backend?.backend||'codex';return uiH`<section class="ai-account-usage" id="ai-account-usage">${provider==='ollama'?'':aiAccountUsageContent(provider)}</section>`;}
function quotaWindow(minutes){if(minutes===10080)return uiT('Limit tygodniowy');if(minutes===1440)return uiT('Limit 24 h');return minutes%60===0?uiText`Limit ${minutes/60} h`:uiText`Limit ${minutes} min`;}
function aiAccountUsageContent(provider){
 if(provider==='ollama')return '';
 const cached=accountUsageCache[provider],value=cached?.revision===state.ai_backend?.revision?cached:null,loading=accountUsageBusy.has(provider),number=value=>Number(value).toLocaleString(window.SpoofoogleI18n.locale,{maximumFractionDigits:6});
 let content='';
 if(provider==='openai')content=uiH`<p>Zwykły klucz OpenAI API nie udostępnia tu salda. Koszty organizacji wymagają osobnego klucza administracyjnego.</p><a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noopener noreferrer">Rozliczenia OpenAI ↗</a>`;
 else if(value?.status==='ok'){
  if(provider==='deepseek')content=uiH`<p>${value.balances.map(balance=>uiH`<strong>${esc(balance.total_balance)} ${esc(balance.currency)}</strong>`).join(' · ')} · ${value.available?uiT('Środki dostępne'):uiT('Brak dostępnych środków')}</p><p class="muted">Saldo konta DeepSeek. Dostawca nie zwraca tu kosztów dziennych ani tygodniowych.</p>`;
  else{
   content=(value.windows||[]).map(quota=>uiH`<p><strong>${esc(quota.bucket)} · ${quotaWindow(quota.window_minutes)}</strong>: ${esc(number(quota.used_percent))}% ${uiT('wykorzystano')}${quota.resets_at?uiText` · Odnowienie: ${esc(new Date(quota.resets_at*1000).toLocaleString(window.SpoofoogleI18n.locale))}`:''}</p>`).join('');
   if(value.daily_available){const today=new Date().toISOString().slice(0,10),start=new Date(Date.now()-6*86400000).toISOString().slice(0,10);const daily=value.daily||[],day=daily.filter(item=>item.date===today).reduce((sum,item)=>sum+item.tokens,0),week=daily.filter(item=>item.date>=start&&item.date<=today).reduce((sum,item)=>sum+item.tokens,0);content+=uiH`<p>Tokeny konta (UTC): dziś ${esc(number(day))} · ostatnie 7 dni ${esc(number(week))}</p>`;}
   content+=uiH`<p class="muted">Limity całego konta Codex, wspólne z innymi sesjami. Długość okna pochodzi z CLI.</p>`;
  }
  content+=uiH`<small class="muted">Odczyt: ${esc(new Date(value.checked_at*1000).toLocaleString(window.SpoofoogleI18n.locale))}</small>`;
 }else if(value?.status==='missing_key')content=uiH`<p>Najpierw zapisz klucz DeepSeek API.</p>`;
 else if(value?.error_code)content=uiH`<p><strong>${esc(apiIssue(value.error_code).label)}</strong> · ${esc(apiIssue(value.error_code).message)}</p>`;
 else if(value)content=uiH`<p>Nie udało się odczytać salda lub limitów. Sprawdź logowanie, klucz i wersję Codex CLI.</p>`;
 else content=uiH`<p class="muted">Odczyt dotyczy zapisanego konta dostawcy. Nie wykonuje pytania AI ani poleceń HA.</p>`;
 return uiH`<h3>Saldo i limity</h3>${content}${provider!=='openai'?uiH`<div class="voice-actions"><button type="button" class="button secondary" data-account-usage ${loading?'disabled':''}>${loading?uiT('Odczytywanie…'):uiT('Odśwież saldo / limity')}</button></div>`:''}`;
}
$('#main').addEventListener('click',async event=>{
 if(!event.target.closest('[data-account-usage]'))return;
 const provider=$('#ai-provider')?.value;if(!['codex','deepseek'].includes(provider)||accountUsageBusy.has(provider))return;
 const revision=state.ai_backend?.revision;accountUsageBusy.add(provider);syncAiProviderFields();
 try{const value=await api('/api/ai/usage',{provider});if(value.provider!==provider)throw Error('Invalid provider');accountUsageCache[provider]={...value,revision};}
 catch{accountUsageCache[provider]={status:'unavailable',revision};}
 finally{accountUsageBusy.delete(provider);syncAiProviderFields();}
});

let apiModelCatalog=null,apiModelsRevision=null,apiModelsLoading=false,apiModelsProvider=null;

function apiProfile(provider){const b=state.ai_backend||{};return b.providers?.[provider]||{...b,backend:provider,model:provider==='deepseek'?'deepseek-flash':b.model,api_key_configured:provider==='deepseek'?false:b.api_key_configured};}
function apiModelOptions(b,chosen=b.model){
 const provider=b.backend==='deepseek'?'deepseek':'openai';
 const values=[...(apiModelsProvider===provider&&apiModelCatalog?apiModelCatalog:provider==='deepseek'?['deepseek-flash','deepseek-v4-pro']:[])];if(chosen&&!values.includes(chosen))values.unshift(chosen);
 return values.map(name=>uiH`<option value="${esc(name)}" ${name===chosen?'selected':''}>${esc(name)}</option>`).join('');
}

function aiBackendStatus(){
 const b=state.ai_backend||{},auth=state.codex_auth||{},connectionMode=['openai','deepseek','ollama'].includes(b.backend);
 const draft=$('#ai-provider')?.value,pending=draft&&draft!==b.backend;
 const failure=b.providers?.[draft||b.backend]?.last_error;
 if(failure){const issue=apiIssue(failure.error_code);return uiH`<span class="tag ${issue.kind}">${esc(issue.label)}</span><small class="muted">${esc(issue.message)}</small>`;}
 const connected=!pending&&(connectionMode?b.connection_check?.ok===true:auth.installed===true&&auth.authenticated===true&&auth.method==='chatgpt');
 return uiH`<span class="mcp-status ${connected?'is-connected':''}">${pending?uiT('Wybrany · zapisz'):connected?uiT('Połączono'):uiT('Wymaga połączenia')}</span><small class="muted">${connectionMode?uiT(b.backend==='ollama'?'Status według ostatniego testu lokalnego Ollama.':'Status według ostatniego testu API.'):uiT('Status logowania Codex CLI. Nie jest testem odpowiedzi modelu.')}</small>`;
}
function updateAiBackendStatus(){const container=$('#ai-backend-status');if(container)replaceChangedContent(container,aiBackendStatus());}

function aiBackendForm(includeMcp=true){
 const b=state.ai_backend;
 if(!b)return window.SpoofoogleI18n.htmlString('<div class="info-banner">Przeładuj serwer panelu, aby skonfigurować backend API.</div>');
 const apiMode=['openai','deepseek'].includes(b.backend),ollamaMode=b.backend==='ollama',provider=b.backend==='deepseek'?'deepseek':'openai',profile=b.providers?.[provider]||b;
 return (includeMcp?mcpConnectionForm(b):'')+uiH`<form class="card form-card ai-backend-form" id="ai-backend-form" data-backend-revision="${esc(b.revision)}"><h2>Backend AI dla całego domu</h2><div id="ai-backend-status" class="mcp-connection-status">${aiBackendStatus()}</div><p class="muted">Wybór dotyczy wszystkich głośników. Każdy zachowuje własną historię, pokój i kontekst. Proste polecenia nadal mogą być obsługiwane lokalnie przez HA.</p><div class="field"><label for="ai-provider">Sposób połączenia</label><select id="ai-provider" name="backend"><option value="codex" ${!apiMode&&!ollamaMode?'selected':''}>Codex CLI</option><option value="openai" ${b.backend==='openai'?'selected':''}>OpenAI API</option><option value="deepseek" ${b.backend==='deepseek'?'selected':''}>DeepSeek API</option><option value="ollama" ${ollamaMode?'selected':''}>Ollama (lokalny)</option></select></div><section id="codex-auth-controls" ${apiMode||ollamaMode?'hidden':''}><div id="codex-auth-content">${codexAuthContent()}</div><div class="field" id="cli-model-field" ><label for="cli-model">Model Codex CLI</label><select id="cli-model" name="cli_model">${cliModelOptions(b.cli_model||'')}</select><button type="button" class="text-button" data-cli-models>Odśwież modele</button><small id="cli-model-status">Lista modeli pochodzi z zalogowanego Codexa. Wybrany model jest wspólny dla wszystkich głośników.</small></div></section><fieldset id="openai-fields" data-provider="${provider}" ${apiMode?'':'hidden disabled'}><div class="settings-grid"><div class="field"><label for="api-model">Model API</label><select id="api-model" name="model" required>${apiModelOptions({...profile,backend:provider})}</select><div class="voice-actions api-model-actions"><button type="button" class="text-button" data-api-models>Odśwież modele</button><button type="button" class="text-button" data-api-effort-focus>Ustaw effort ↓</button></div><small id="api-model-status">Lista modeli dotyczy wybranego dostawcy i klucza.</small></div><div class="field"><label for="openai-api-key">Klucz API</label><input id="openai-api-key" name="api_key" type="password" autocomplete="new-password" maxlength="2048" placeholder="${profile.api_key_configured?uiT('Klucz jest zapisany · puste pole zachowuje klucz'):'sk-…'}"><small id="api-key-status">${profile.api_key_configured?uiT('Klucz jest skonfigurowany.'):uiT('Brak klucza API.')}</small><small>Nigdy nie odsyłamy klucza do przeglądarki.</small><div class="voice-actions"><button type="button" class="button secondary" data-delete-api-key disabled>Usuń klucz API</button></div><small id="api-key-delete-note"></small></div><div class="field"><label class="toggle-field" id="api-web-search-field"><input name="web_search" type="checkbox" ${profile.web_search?'checked':''}> Wyszukiwanie w internecie przez OpenAI API</label></div></div><p class="muted" id="api-provider-note"></p><p class="muted">HA jest opcjonalny. Klucze i modele OpenAI oraz DeepSeek są zapisywane osobno.</p><p class="muted">API jest rozliczane przez wybranego dostawcę. Test sprawdza dostęp do modelu i MCP, bez wykonywania poleceń w domu; nie sprawdza salda ani odpowiedzi głosowej.</p><div class="voice-actions"><button type="button" class="button secondary" data-api-check>Sprawdź API i MCP</button></div></fieldset><fieldset id="ollama-fields" ${ollamaMode?'':'hidden disabled'}><div class="settings-grid"><div class="field"><label for="ollama-base-url">Adres Ollama</label><input id="ollama-base-url" name="base_url" type="url" required maxlength="512" value="${esc(b.base_url||b.ollama?.base_url||'http://192.168.0.31:11434')}" placeholder="http://192.168.0.31:11434"><small>Adres HTTP prywatnego serwera Ollama w sieci lokalnej. Nie używaj adresu publicznego.</small></div><div class="field"><label for="ollama-model">Model lokalny</label><input id="ollama-model" name="model" required maxlength="100" value="${esc(ollamaMode?b.model:(b.ollama?.model||'gemma4:12b'))}" placeholder="gemma4:12b"><small>Nazwa musi dokładnie odpowiadać modelowi zainstalowanemu w Ollama.</small></div></div><p class="muted">Połączenie używa natywnego Ollama API. Nie wymaga klucza API ani wysyłania rozmów do dostawcy chmurowego.</p><div class="voice-actions"><button type="button" class="button secondary" data-ollama-check>Sprawdź Ollama i MCP</button></div></fieldset>${aiAccountUsage()}<p id="ai-backend-error" role="alert" class="form-error"></p><div class="save-row"><span>Ustawienia dostawcy są wspólne</span><button type="submit" class="button primary">Zapisz backend AI</button></div></form>`;
}

function syncAiProviderCards(){
 document.querySelectorAll('[data-ai-provider]').forEach(card=>{
  const chosen=$('#ai-provider')?.value||state.ai_backend?.backend;const active=card.dataset.aiProvider===chosen;card.classList.toggle('selected',active);
  const badge=card.querySelector('.tag');if(badge){badge.textContent=active?(chosen===state.ai_backend?.backend?uiT('Aktywny'):uiT('Wybrany · zapisz')):uiT('Dostępny');badge.className='tag '+(active?'green':'neutral');}
 });
}

function syncAiProviderFields(){
 const provider=$('#ai-provider'),fields=$('#openai-fields');if(!provider||!fields)return;
 syncAiProviderCards();
 const usage=$('#ai-account-usage');if(usage)replaceChangedContent(usage,aiAccountUsageContent(provider.value));
 const apiMode=['openai','deepseek'].includes(provider.value),ollamaMode=provider.value==='ollama',chosen=provider.value==='deepseek'?'deepseek':'openai',profile=apiProfile(chosen);
 if(fields.dataset.provider!==chosen){
  fields.dataset.provider=chosen;$('#openai-api-key').value='';
  $('#api-model').innerHTML=apiModelOptions(profile);fields.querySelector('[name=web_search]').checked=!!profile.web_search;
 }
 fields.hidden=!apiMode;fields.disabled=!apiMode;const ollama=$('#ollama-fields');if(ollama){ollama.hidden=!ollamaMode;ollama.disabled=!ollamaMode;}const auth=$('#codex-auth-controls');if(auth)auth.hidden=apiMode||ollamaMode;
 const cliModelField=$('#cli-model-field');if(cliModelField)cliModelField.hidden=apiMode||ollamaMode;const usageSection=$('#ai-account-usage');if(usageSection)usageSection.hidden=ollamaMode;
 const web=$('#api-web-search-field');if(web){web.hidden=chosen==='deepseek';web.querySelector('input').disabled=chosen==='deepseek';}
 $('#openai-api-key').placeholder=profile.api_key_configured?uiT('Klucz jest zapisany · puste pole zachowuje klucz'):'sk-…';
 setStableText($('#api-key-status'),profile.api_key_configured?uiT('Klucz jest skonfigurowany.'):uiT('Brak klucza API.'));
 const remove=$('[data-delete-api-key]');if(remove)remove.disabled=!(profile.api_key_saved??profile.api_key_source==='file');
 setStableText($('#api-key-delete-note'),profile.api_key_source==='environment'?uiT('Klucz ze środowiska serwera — nie można usunąć go z panelu.'):'');
 setStableText($('#api-provider-note'),chosen==='deepseek'?uiT('DeepSeek: Niski wyłącza rozumowanie, Średni używa low, Wysoki używa high. Wyszukiwanie WWW nie jest dostępne w tej integracji.'):uiT('Effort OpenAI API ustawisz w sekcji Odpowiedzi.'));
 const effortLabel=$('label[for="effort"]');if(effortLabel)setStableText(effortLabel,ollamaMode?'Effort nie dotyczy Ollama':apiMode?(chosen==='deepseek'?'Effort DeepSeek API':'Effort OpenAI API'):'Effort Codex CLI');
 if(!apiMode&&!ollamaMode&&!cliModelsLoaded&&!cliModelsLoading)loadCliModels();
 const revision=chosen+':'+state.ai_backend?.revision;
 if(apiMode&&profile.api_key_configured&&apiModelsRevision!==revision&&!apiModelsLoading)loadApiModels();
}

async function loadApiModels(){
 if(apiModelsLoading||!$('#api-model'))return;
 const provider=$('#ai-provider')?.value==='deepseek'?'deepseek':'openai',profile=apiProfile(provider),key=$('#openai-api-key')?.value.trim()||'',revision=provider+':'+state.ai_backend?.revision;
 if(!key&&!profile.api_key_configured){$('#api-model-status').textContent=uiT('Wpisz klucz API i kliknij Odśwież modele. Klucz zostanie zapisany dopiero po zapisaniu backendu.');return;}
 apiModelsLoading=true;$('#api-model-status').textContent=uiT('Pobieranie modeli dostępnych dla klucza…');
 try{
  const result=await api('/api/ai/models',{provider,...(key?{api_key:key}:{})});
  if(!Array.isArray(result.models)||result.models.some(name=>typeof name!=='string'))throw Error(uiT('Nieprawidłowa lista modeli z backendu.'));
  if(!$('#api-model')||$('#ai-provider').value!==provider||($('#openai-api-key')?.value.trim()||'')!==key)return;
  apiModelCatalog=result.models;apiModelsRevision=revision;apiModelsProvider=provider;
  const select=$('#api-model'),chosen=select.value||profile.model;
  select.innerHTML=apiModelOptions(profile,chosen);
  $('#api-model-status').textContent=uiT('Dostępnych modeli: ')+result.models.length;
 }catch(error){if($('#api-model-status'))$('#api-model-status').textContent=error.message;apiModelsRevision=revision;}
 finally{apiModelsLoading=false;}
}
$('#main').addEventListener('change',e=>{if(e.target.id==='ai-provider'){syncAiProviderFields();updateAiBackendStatus();}});
$('#main').addEventListener('click',e=>{
 if(e.target.closest('[data-api-models]'))loadApiModels();
 if(e.target.closest('[data-api-effort-focus]')){if(page==='ai'){settingsSections.ai='responses';applySettingsSection();}const field=$('#effort');if(field){field.scrollIntoView({block:'center',behavior:'smooth'});field.focus({preventScroll:true});}}
});

$('#main').addEventListener('click',async event=>{
 const button=event.target.closest('[data-delete-api-key]');if(!button||button.disabled||savingSettings)return;
 const form=$('#ai-backend-form'),provider=$('#ai-provider').value;
 if($('#openai-api-key').value.trim()){toast(uiT('Najpierw zapisz zmiany formularza.'));return;}
 savingSettings=true;stateEpoch++;form.inert=true;let removed=false;
 try{
  const result=await api('/api/ai/key/delete',{provider,expected_revision:form.dataset.backendRevision});
  if(!result.ai_backend?.revision)throw Error(uiT('Backend nie potwierdził odczytu ustawień AI.'));
  state.ai_backend=result.ai_backend;form.dataset.backendRevision=result.ai_backend.revision;accountUsageCache={};removed=true;
  toast(uiT('Klucz API usunięty. Wybrany backend pozostaje bez zmian.'));
 }catch(error){$('#ai-backend-error').textContent=error.message;toast(error.message);}
 finally{savingSettings=false;if(form.isConnected)form.inert=false;}
 if(removed){syncAiProviderFields();updateAiBackendStatus();if(!dirty)await refresh();}
});

$('#main').addEventListener('submit',async e=>{
 if(e.target.id!=='ai-backend-form')return;
 e.preventDefault();if(savingSettings)return;
 const f=e.target,v=new FormData(f),data={expected_revision:f.dataset.backendRevision,backend:v.get('backend')};
 if(data.backend==='codex')data.cli_model=String(v.get('cli_model')||'').trim();
 if(['openai','deepseek'].includes(data.backend)){
  data.api_provider=data.backend;
  Object.assign(data,{model:String(v.get('model')).trim(),web_search:data.backend==='openai'&&v.has('web_search')});
  for(const field of ['api_key'])if(String(v.get(field)||'').trim())data[field]=String(v.get(field)).trim();
 }else if(data.backend==='ollama'){
  data.base_url=String(v.get('base_url')||'').trim();data.model=String(v.get('model')||'').trim();
 }
 savingSettings=true;stateEpoch++;f.inert=true;let saved=false;
 try{
  const result=await api('/api/ai',data);
  if(!result.ai_backend?.revision)throw Error(uiT('Backend nie potwierdził odczytu ustawień AI.'));
  state.ai_backend=result.ai_backend;syncAiProviderCards();dirtyForms.delete(f.id);dirty=dirtyForms.size>0;
  for(const field of ['api_key'])f.elements.namedItem(field).value='';
  saved=true;toast(uiT('Backend AI zapisany. Kolejne pytania użyją wybranego połączenia.'));
 }catch(error){$('#ai-backend-error').textContent=error.message;toast(error.message);}
 finally{savingSettings=false;if(f.isConnected)f.inert=false;}
 if(saved)await refresh();
});

$('#main').addEventListener('click',async e=>{
 const b=e.target.closest('[data-api-check],[data-ollama-check]');if(!b)return;
 if(dirty||savingSettings){toast(uiT('Najpierw zapisz zmiany formularza.'));return;}
 savingSettings=true;stateEpoch++;b.disabled=true;let checked=false;
 try{
  const result=await api('/api/ai/check',{});state.ai_backend=result.ai_backend;checked=true;
  toast(uiT(state.ai_backend.backend==='ollama'?'Połączenie Ollama i MCP potwierdzone. Test nie wykonywał akcji w domu.':'Połączenie API potwierdzone. Test nie wykonywał akcji w domu.'));
 }catch(error){const message=$('#ai-backend-error');if(message)message.textContent=error.message;toast(error.message);}
 finally{savingSettings=false;if(b.isConnected)b.disabled=false;}
 if(checked)await refresh();
});

let codexAuthBusy=false,codexAuthPolling=false;
let codexAuthFeedback='';

function codexAuthContent(){
 const a=state.codex_auth;
 if(!a)return window.SpoofoogleI18n.htmlString('<p class="muted">Przeładuj serwer panelu, aby odczytać autoryzację Codexa.</p>');
 const job=a.job,active=job&&['starting','waiting','completing'].includes(job.state);
 const minutes=job?.remaining_seconds===undefined?'':Math.floor(job.remaining_seconds/60)+':'+String(job.remaining_seconds%60).padStart(2,'0');
 return uiH`<div class="codex-auth-heading"><h3>Konto ChatGPT dla wszystkich głośników</h3>${tag(a.authenticated&&a.method==='chatgpt'?uiT('Zalogowano przez ChatGPT'):a.method==='api'?uiT('Logowanie API'):uiT('Wymagane logowanie'),a.authenticated&&a.method==='chatgpt'?'green':'amber')}</div><p class="muted">${esc(uiT(a.message))}<br>To logowanie jest wspólne. Rozmowy i kontekst głośników pozostają osobne.</p>${active?uiH`<div class="info-banner"><div><strong>${esc(uiT(job.message))}</strong>${job.state==='waiting'?uiH`<div class="field codex-code"><label for="codex-device-code">Jednorazowy kod · ważny jeszcze ${minutes}</label><input id="codex-device-code" value="${esc(job.user_code)}" readonly autocomplete="off" spellcheck="false"><div class="voice-actions"><button type="button" class="button secondary" data-codex-auth-copy>Kopiuj kod</button><a class="button primary" href="${esc(job.verification_uri)}" target="_blank" rel="noopener noreferrer">Otwórz logowanie OpenAI ↗</a></div></div><p>Zaloguj się na stronie OpenAI i wpisz kod. Panel nie prosi o hasło ChatGPT.</p>`:''}</div></div><button type="button" class="button secondary" data-codex-auth-action="cancel" data-job-id="${esc(job.id)}" ${codexAuthBusy||job.state==='completing'?'disabled':''}>Anuluj logowanie</button>`:uiH`${job?uiH`<p class="muted" role="status">${esc(uiT(job.message))}</p>`:''}<div class="voice-actions"><button type="button" class="button primary" data-codex-auth-action="start" ${codexAuthBusy||!a.installed||!a.login_allowed?'disabled':''}>${a.authenticated&&a.method==='chatgpt'?uiT('Zaloguj ponownie / zmień konto'):uiT('Zaloguj do ChatGPT')}</button><button type="button" class="button secondary" data-codex-auth-action="status" ${codexAuthBusy?'disabled':''}>Sprawdź stan</button></div>`}<p class="codex-auth-feedback" role="status" aria-live="polite">${esc(codexAuthFeedback)}</p><p class="speech-note muted">Dotychczasowe konto pozostaje aktywne do zakończenia nowego logowania. Po autoryzacji zostanie wybrane CLI, o ile w międzyczasie nie zmienisz ustawień backendu. Jeśli kod się nie pojawia, włącz logowanie kodem urządzenia w ustawieniach bezpieczeństwa ChatGPT.</p>`;
}

function setStableText(node,text){if(node&&node.textContent!==text&&!selectionTouches(node))node.textContent=text;}
function selectionTouches(node){
 const selection=window.getSelection();if(!selection||selection.isCollapsed||!selection.rangeCount)return false;
 try{return selection.getRangeAt(0).intersectsNode(node);}catch{return false;}
}
function nodeKey(node){if(node.nodeType!==1)return null;return node.id||node.getAttribute('data-room-speaker')||node.getAttribute('data-setup-speaker')&&node.getAttribute('data-setup-speaker')+':'+node.getAttribute('data-setup-action');}
function patchChildren(parent,next){
 const keyed=new Map([...parent.childNodes].filter(node=>nodeKey(node)).map(node=>[nodeKey(node),node]));let cursor=parent.firstChild;
 for(const fresh of [...next.childNodes]){
  const key=nodeKey(fresh);let current=key?keyed.get(key):cursor;
  if(current&&(current.nodeType!==fresh.nodeType||current.nodeName!==fresh.nodeName||nodeKey(current)!==key))current=null;
  if(!current){current=fresh.cloneNode(true);parent.insertBefore(current,cursor);}
  else{if(current!==cursor)parent.insertBefore(current,cursor);patchNode(current,fresh);}
  cursor=current.nextSibling;
 }
 while(cursor){const remove=cursor;cursor=cursor.nextSibling;if(!selectionTouches(remove)&&!remove.contains?.(document.activeElement))remove.remove();}
}
function patchNode(current,fresh){
 if(current.isEqualNode(fresh))return;
 if(current.nodeType!==1){if(!selectionTouches(current))current.nodeValue=fresh.nodeValue;return;}
 if(current.matches('form')&&dirtyForms.has(current.id))return;
 if(current===document.activeElement&&current.matches('input,textarea,select'))return;
 for(const attribute of [...current.attributes])if(attribute.name!=='open'&&!fresh.hasAttribute(attribute.name))current.removeAttribute(attribute.name);
 for(const attribute of [...fresh.attributes])if(attribute.name!=='open'&&current.getAttribute(attribute.name)!==attribute.value)current.setAttribute(attribute.name,attribute.value);
 patchChildren(current,fresh);
 if(current.matches('input:not([type=file]),textarea,select')){if(current.value!==fresh.value)current.value=fresh.value;if(current.matches('input'))current.checked=fresh.checked;}
}
function replaceChangedContent(container,html){
 const template=document.createElement('template');template.innerHTML=html;patchChildren(container,template.content);
}

function updateCodexAuth(){
 const container=$('#codex-auth-content');if(!container||!state)return;
 if(document.activeElement?.id==='codex-device-code'&&state.codex_auth?.job?.state==='waiting')return;
 replaceChangedContent(container,codexAuthContent());updateAiBackendStatus();
}

async function pollCodexAuth(){
 if(codexAuthBusy||codexAuthPolling||!state||!['ai','setup'].includes(page)||document.hidden)return;
 const job=state.codex_auth?.job;if(!job||!['starting','waiting','completing'].includes(job.state))return;
 codexAuthPolling=true;
 try{
  const result=await api('/api/codex/auth');state.codex_auth=result.codex_auth;updateCodexAuth();
  if(!['starting','waiting','completing'].includes(result.codex_auth.job?.state))await refresh();
 }catch(error){toast(error.message);}
 finally{codexAuthPolling=false;}
}
setInterval(pollCodexAuth,1000);

$('#main').addEventListener('click',async e=>{
 const copy=e.target.closest('[data-codex-auth-copy]');
 if(copy){
  const input=$('#codex-device-code');if(!input)return;
  try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(input.value);toast(uiT('Kod skopiowany.'));}
  catch{input.focus();input.select();toast(uiT('Kod zaznaczony — skopiuj go Ctrl+C.'));}return;
 }
 const button=e.target.closest('[data-codex-auth-action]');if(!button)return;
 if(codexAuthBusy||savingSettings){toast(uiT('Trwa inna operacja.'));return;}
 if(dirty){toast(uiT('Najpierw zapisz zmiany formularza.'));return;}
 codexAuthBusy=true;button.disabled=true;codexAuthFeedback=button.dataset.codexAuthAction==='status'?uiT('Sprawdzanie stanu logowania…'):'';updateCodexAuth();
 try{
  const data={action:button.dataset.codexAuthAction};if(data.action==='cancel')data.job_id=button.dataset.jobId;
  const result=await api('/api/codex/auth',data);state.codex_auth=result.codex_auth;if(data.action==='status'){const a=result.codex_auth;codexAuthFeedback=uiT('Sprawdzono o ')+new Date().toLocaleTimeString(window.SpoofoogleI18n.locale)+': '+(a.authenticated&&a.method==='chatgpt'?uiT('Zalogowano przez ChatGPT.'):a.authenticated?uiT('Zalogowano inną metodą niż ChatGPT.'):uiT('Brak aktywnego logowania ChatGPT.'))+' '+uiT(a.message);toast(codexAuthFeedback);}updateCodexAuth();
 }catch(error){codexAuthFeedback=uiT('Sprawdzenie nie powiodło się: ')+error.message;toast(error.message);}
 finally{codexAuthBusy=false;updateCodexAuth();}
});

let cliModels=[],cliModelsLoaded=false,cliModelsLoading=false;

function cliModelOptions(chosen){
 const items=[uiH`<option value="">Domyślny model Codexa</option>`,...cliModels.map(m=>uiH`<option value="${esc(m.id)}" ${m.id===chosen?'selected':''}>${esc(m.name)} · ${esc(m.id)}</option>`)];
 if(chosen&&!cliModels.some(m=>m.id===chosen))items.push(uiH`<option value="${esc(chosen)}" selected>${esc(chosen)} · zapisany</option>`);
 return items.join('');
}

async function loadCliModels(){
 if(cliModelsLoading||!$('#cli-model'))return;cliModelsLoading=true;
 const note=$('#cli-model-status');if(note)note.textContent=uiT('Pobieranie modeli z Codex CLI…');
 try{const result=await api('/api/codex/models');if(!Array.isArray(result.models)||result.models.some(m=>typeof m.id!=='string'))throw Error(uiT('Nieprawidłowa lista modeli Codexa.'));cliModels=result.models;cliModelsLoaded=true;
 const select=$('#cli-model');if(select){const chosen=select.value;select.innerHTML=cliModelOptions(chosen);$('#cli-model-status').textContent=uiT('Pobrano z Codex CLI: ')+cliModels.length+uiT(' modeli. Ustawienie wspólne dla wszystkich głośników.');}
 }catch(error){cliModelsLoaded=true;if($('#cli-model-status'))$('#cli-model-status').textContent=error.message+uiT(' Kliknij Odśwież modele.');}
 finally{cliModelsLoading=false;}
}
$('#main').addEventListener('click',e=>{
 if(e.target.closest('[data-cli-models]'))loadCliModels();
 const card=e.target.closest('[data-ai-provider]');if(!card||!$('#ai-provider'))return;
 $('#ai-provider').value=card.dataset.aiProvider;$('#ai-provider').dispatchEvent(new Event('change',{bubbles:true}));
});

window.addEventListener('spoofoogle-language-change',()=>{$('#login-error').textContent='';$('#toast').classList.remove('visible');rerenderForLanguage();});

function rerenderForLanguage(){
 if(!state||savingSettings)return;
 const values=Array.from(document.querySelectorAll('#main input,#main textarea,#main select')).map((element,index)=>({id:element.id,name:element.name,form:element.form?.id,index,value:element.value,checked:element.checked}));
 const previousDirty=dirty,previousPreview=previewBusy;
 document.querySelector('#voice-sample')?.pause();dirty=false;previewBusy=false;
 try{render();}finally{dirty=previousDirty;previewBusy=previousPreview;}
 const elements=Array.from(document.querySelectorAll('#main input,#main textarea,#main select'));
 for(const saved of values){const element=saved.id?elements.find(e=>e.id===saved.id):elements.find(e=>saved.form&&e.form?.id===saved.form&&e.name===saved.name)||elements[saved.index];if(element){if(element.id==='piper-voice'){const code=values.find(v=>v.id==='speech-language')?.value;const voices=state.voice_catalog.voices.filter(v=>v.language===code);element.innerHTML=voices.map(v=>uiH`<option value="${esc(v.id)}">${esc(voiceLabel(v))}</option>`).join('');}element.value=saved.value;if(element.type==='checkbox')element.checked=saved.checked;}}
 if($('#ai-provider')){syncAiProviderFields();for(const id of ['api-model','openai-api-key']){const saved=values.find(value=>value.id===id),el=document.getElementById(id);if(saved&&el){if(el.tagName==='SELECT'&&![...el.options].some(option=>option.value===saved.value))el.add(new Option(saved.value,saved.value));el.value=saved.value;}}updateAiBackendStatus();}
 updateConfigurationStatus();updateSpeechStatus();
}

function languageOptions(selected,auto=false){const languages=state.voice_catalog.languages||{pl:'Polski',en:'English',de:'Deutsch',fr:'Français',es:'Español',it:'Italiano',nl:'Nederlands'};return [...(auto?[['auto',uiT('Wykryj automatycznie')]]:[]),...Object.entries(languages)].map(([code,name])=>uiH`<option value="${esc(code)}" ${code===selected?'selected':''}>${esc(name)}</option>`).join('');}

function updateWhisperStatus(){const select=$('#whisper-model');if(!select)return;const job=state.voice_catalog.whisper_download||{},model=state.voice_catalog.whisper_models?.find(m=>m.id===select.value),installed=model?.installed??select.value===state.settings.speech.whisper_model;$('#whisper-download').disabled=installed||job.status==='downloading';$('#whisper-save').disabled=!installed;setStableText($('#whisper-job'),job.status==='downloading'?uiT('Pobieranie i sprawdzanie modelu…'):job.status==='error'?uiT(job.message):installed?uiT('Model gotowy.'):uiT('Najpierw pobierz wybrany model.'));}
$('#main').addEventListener('change',e=>{if(e.target.id==='whisper-model')updateWhisperStatus();if(e.target.id==='speech-language'){const select=$('#piper-voice'),code=e.target.value;select.innerHTML=state.voice_catalog.voices.filter(v=>v.language===code).map(v=>uiH`<option value="${esc(v.id)}">${esc(voiceLabel(v))}</option>`).join('');updateSpeechStatus();}});

function pipelineRows(selected){
 const settings=state.settings||{},speech=settings.speech||{},ai=state.ai_backend||{},backend=ai.backend||settings.backend,missing=uiT('Brak danych');
 const provider={codex:'Codex CLI',openai:'OpenAI API',deepseek:'DeepSeek API'}[backend]||missing;
 const model=['openai','deepseek'].includes(backend)?(ai.providers?.[backend]?.model||ai.model):settings.model;
 const text=value=>typeof value==='string'&&value.trim()?value:missing;
 const language=code=>code==='auto'?uiT('Wykryj automatycznie'):code?(state.voice_catalog?.languages?.[code]||code):missing;
 const numeric=(value,suffix)=>typeof value==='number'&&Number.isFinite(value)?value.toLocaleString(window.SpoofoogleI18n.locale)+suffix:missing;
 return [
  ['mic',selected?text(selected.model):uiT('Głośniki w domu'),selected?(selected.room||uiT('Pokój nieprzypisany')):uiT('Osobny kontekst każdego urządzenia')],
  ['wave','Whisper · '+text(speech.whisper_model),uiT('Lokalnie')+' · '+language(speech.whisper_language)+' · beam '+numeric(speech.whisper_beam_size,'')],
  ['spark',provider+' · '+uiT(text(model)),typeof settings.local_first==='boolean'?(settings.local_first?uiT('Lokalne HA przed AI'):uiT('Obsługa przez AI')):missing],
  ['speaker','Piper · '+text(speech.piper_voice),language(speech.speech_language)+' · '+numeric(speech.piper_speed,'×')]
 ];
}

function mcpConnectionStatus(b){const check=b.mcp_connection_check||{};return uiH`<span id="ha-mcp-status" class="mcp-status ${check.ok===true?'is-connected':''}" role="status">${check.ok===true?uiT('Połączono'):check.ok===false?uiT('Nie udało się połączyć'):uiT('Połączenie niesprawdzone')}</span>${check.checked_at?uiH`<small class="muted">Ostatnie sprawdzenie: ${esc(new Date(check.checked_at*1000).toLocaleString())}</small>`:''}`;}
function mcpUrlHelp(){return uiH`<details class="mcp-url-help"><summary>Skąd wziąć adres HA-MCP?</summary><p><strong>Integracja HA-MCP Server</strong></p><ol><li>W HA: Ustawienia → Urządzenia i usługi → HA-MCP → HA-MCP Server → Konfiguruj.</li><li>Włącz dostęp „Sieć lokalna”, zatwierdź i otwórz konfigurację ponownie. Skopiuj cały lokalny URL oznaczony „direct access” — zwykle port 9584.</li></ol><p><strong>Dodatek Home Assistant MCP Server</strong></p><ol><li>W HA: Ustawienia → Aplikacje/Dodatki → Home Assistant MCP Server. Uruchom dodatek.</li><li>Otwórz Logi i skopiuj cały adres z wiersza „MCP Server URL” — zwykle port 9583.</li></ol><p>Wklej pełny lokalny URL ze ścieżką /private_…, pozostaw Bearer pusty i wybierz Zapisz → Sprawdź połączenie. To nie jest adres panelu HA. Tajny URL traktuj jak hasło.</p><p class="mcp-doc-links"><a href="https://github.com/homeassistant-ai/ha-mcp#-get-started" target="_blank" rel="noopener noreferrer">Instrukcja integracji HA-MCP ↗</a><a href="https://github.com/homeassistant-ai/ha-mcp/blob/master/homeassistant-addon/DOCS.md#installation" target="_blank" rel="noopener noreferrer">Instrukcja dodatku ↗</a></p></details>`;}
function mcpConnectionForm(b){return uiH`<form id="ha-mcp-form" class="card form-card" data-backend-revision="${esc(b.revision)}"><h2>Połączenie z Home Assistant</h2><div id="ha-mcp-connection-status" class="mcp-connection-status">${mcpConnectionStatus(b)}</div><p>Wspólne dla głośników, pokoi i wszystkich backendów AI. Nie wymaga klucza API.</p>${haSpeakerModeNotice(b)}<p><strong>${b.mcp_configured?uiT('Adres MCP jest zapisany. Sprawdź połączenie przed konfiguracją głośnika.'):uiT('Brak konfiguracji MCP. Najpierw zapisz adres serwera.')}</strong></p><div class="settings-grid"><div class="field"><label for="ha-mcp-url">Adres serwera HTTP MCP</label><input id="ha-mcp-url" name="url" type="password" autocomplete="new-password" ${b.mcp_configured?'':'required'} maxlength="2048" placeholder="Pełny adres z logów serwera MCP, ze ścieżką">${b.mcp_configured?uiH`<small>Puste pole zachowuje zapisany adres.</small>`:''}</div><div class="field"><label for="ha-mcp-token">Token Bearer MCP (opcjonalny)</label><input id="ha-mcp-token" name="token" type="password" autocomplete="new-password" maxlength="2048"></div></div>${mcpUrlHelp()}<p class="muted">Zmiana adresu bez tokenu usuwa poprzedni token tego połączenia.</p><p class="muted">Po zmianie połączenia uruchom ponownie obsługę już działających głośników.</p><p id="ha-mcp-feedback" role="status" aria-live="polite"></p><div class="save-row"><button type="button" class="button secondary" data-mcp-check ${b.mcp_configured?'':'disabled'}>Sprawdź połączenie z HA</button><button type="submit" class="button primary">Zapisz połączenie z HA</button></div></form>`;}

$('#main').addEventListener('submit',async e=>{
 if(e.target.id!=='ha-mcp-form')return;e.preventDefault();if(savingSettings)return;
 const f=e.target,v=new FormData(f);savingSettings=true;stateEpoch++;f.inert=true;let saved=false;
 try{const result=await api('/api/mcp',{expected_revision:f.dataset.backendRevision,url:String(v.get('url')||'').trim(),token:String(v.get('token')||'').trim()});state.ai_backend=result.ai_backend;dirtyForms.delete(f.id);dirty=dirtyForms.size>0;areaState=null;f.reset();saved=true;toast(uiT('Połączenie MCP zapisane. Teraz sprawdź dostęp do HA.'));}
 catch(error){$('#ha-mcp-feedback').textContent=error.message;toast(error.message);}
 finally{savingSettings=false;if(f.isConnected)f.inert=false;}
 if(saved)await refresh();
});

$('#main').addEventListener('click',async e=>{
 const button=e.target.closest('[data-mcp-check]');if(!button)return;
 if(dirty||savingSettings){toast(uiT('Najpierw zapisz zmiany formularza.'));return;}
 savingSettings=true;button.disabled=true;
 try{const result=await api('/api/mcp/check',{});$('#ha-mcp-feedback').textContent=uiT(result.mcp.message);haWizardCheck=result.mcp.ok===true;state.ai_backend={...state.ai_backend,mcp_connection_check:{ok:result.mcp.ok===true,checked_at:Date.now()/1000}};$('#ha-mcp-connection-status').innerHTML=mcpConnectionStatus(state.ai_backend);toast(uiT(result.mcp.message));}
 catch(error){$('#ha-mcp-feedback').textContent=error.message;}
 finally{savingSettings=false;if(button.isConnected)button.disabled=false;}
});

/* Release updates: no arbitrary URLs or commands are accepted from the browser. */
const updateMessages={
 queued:'Aktualizacja oczekuje na uruchomienie.',downloading:'Pobieranie i sprawdzanie wydania…',dependencies:'Przygotowanie zależności; głośniki nadal działają.',backing_up:'Tworzenie kopii konfiguracji i danych użytkownika…',installing:'Instalowanie wydania…',restarting:'Uruchamianie usług i kontrola nowej wersji…',rolling_back:'Przywracanie poprzedniej wersji…',complete:'Aktualizacja zakończona.',failed:'Aktualizacja nie powiodła się.',
 configuration_busy:'Najpierw poczekaj na zakończenie mapowania HA.',
 setup_required:'Aktualizator wymaga jednorazowego przygotowania na serwerze.',local_source_changes:'Pliki aplikacji zostały zmienione lokalnie. Aktualizacja została zablokowana, aby ich nie nadpisać.',source_data_conflict:'Wydanie koliduje z plikiem użytkownika. Aktualizacja została zablokowana.',disk_space:'Za mało wolnego miejsca na kopię danych i aktualizację.',network_error:'Nie udało się pobrać danych z GitHub. Spróbuj ponownie później.',release_assets_missing:'Wydanie nie zawiera kompletu plików aktualizacji.',release_metadata:'Nieprawidłowe dane wydania.',release_checksum:'Suma kontrolna wydania jest niezgodna. Niczego nie instalowano.',source_integrity:'Pliki wydania nie przeszły kontroli integralności.',incompatible_release:'To wydanie wymaga innego formatu danych lub aktualizatora. Instalacja automatyczna jest zablokowana.',python_version:'Wydanie wymaga nowszego Pythona. Najpierw zaktualizuj system.',check_required:'Sprawdź ponownie dostępne wydania przed instalacją.',update_busy:'Aktualizacja już trwa.',service_start_failed:'Nie udało się uruchomić usługi aktualizacji. Sprawdź jej instalację.',health_check_failed:'Nowa wersja nie przeszła kontroli uruchomienia.',rollback_failed:'Nie udało się potwierdzić przywrócenia poprzedniej wersji. Wymagana pomoc na serwerze.',interrupted_update:'Aktualizacja została przerwana; zachowano lub przywrócono poprzednią wersję.',update_failed:'Aktualizacja nie powiodła się. Szczegóły są dostępne na serwerze.'
};
function updateMessage(code){return uiT(updateMessages[code]||updateMessages.update_failed);}
function updatesPage(){return title(uiT('Aktualizacje'),uiT('Wspólne dla całej instalacji'))+updatesCard();}
function updatesCard(){
 const u=state.updates||{},release=u.release||{},job=u.job||{};
 return uiH`<section class="card form-card updates-card"><h2>Aktualizacje</h2><p class="settings-scope-label">Wspólne dla całej instalacji</p><div class="service-list"><div class="service-row"><span>Obecna wersja</span><strong>${esc(u.current_version||state.version)}</strong></div>${release.version?uiH`<div class="service-row"><span>Najnowsze wydanie</span><strong>${esc(release.version)}</strong></div>`:''}</div><p>Aktualizacja zachowuje konfigurację, klucze, modele i profile głośników. Przed zmianą tworzy lokalną kopię danych.</p>${!u.configured?uiH`<div class="info-banner"><div><strong>Aktualizator wymaga przygotowania</strong><p>Na istniejącej instalacji uruchom jednorazowo w katalogu projektu:</p><code>sudo .venv/bin/python linux/install_generic.py --component manager</code><p>Polecenie zarejestruje usługę aktualizacji i uruchomi ponownie obsługę głośników.</p></div></div>`:''}<div class="toggle-field"><input id="update-prereleases" type="checkbox" ${(updatePrereleaseChoice??release.prereleases??String(state.version).includes('-'))?'checked':''}><label for="update-prereleases">Uwzględnij wersje testowe</label></div><div class="button-row"><button type="button" class="button secondary" data-update-check ${u.busy?'disabled':''}>Sprawdź aktualizacje</button>${release.available?uiH`<button type="button" class="button primary" data-update-install="${esc(release.version)}" ${!u.configured||u.busy?'disabled':''}>Zaktualizuj</button>`:''}</div><p role="status">${u.busy||job.state?esc(updateMessage(job.state)):release.error?esc(updateMessage(release.error)):release.checked_at?(release.available?uiT('Dostępna jest nowa wersja.'):uiT('Brak nowszego wydania w wybranym kanale.')):''}</p>${job.error?uiH`<p class="muted">${esc(updateMessage(job.error))}</p>`:''}${job.rolled_back?uiH`<p>Przywrócono poprzedni kod i dane z kopii.</p>`:''}${job.backup?uiH`<p class="muted">Kopia na serwerze: <code>runtime/updates/${esc(job.backup)}</code></p>`:''}${release.notes?uiH`<details><summary>Opis wydania</summary><p class="release-notes">${esc(release.notes)}</p><a class="text-button" href="${esc(release.url)}" target="_blank" rel="noopener noreferrer">Wydanie na GitHub ↗</a></details>`:''}<details><summary>Co dzieje się podczas aktualizacji?</summary><p>Pobieranie i instalacja zależności odbywają się przed przerwą. Na czas kopii i przełączenia wersji obsługa głosowa oraz panel zostaną zatrzymane. Nie aktualizuj podczas rozmowy ani aktywnego timera.</p><p>Jeśli nowa wersja nie uruchomi się poprawnie, aktualizator spróbuje przywrócić poprzedni kod, środowisko i dane. Kopie zawierają dane prywatne i pozostają na serwerze; nie są wysyłane do GitHub.</p></details></section>`;
}
let updateBusy=false,updatePrereleaseChoice=null;
$('#main').addEventListener('change',event=>{if(event.target.id==='update-prereleases')updatePrereleaseChoice=event.target.checked;});
$('#main').addEventListener('click',async event=>{
 const button=event.target.closest('[data-update-check],[data-update-install]');if(!button||updateBusy)return;
 const target=button.dataset.updateInstall;
 if(target&&!window.confirm(uiT('Zainstalować aktualizację? Panel i obsługa głosowa zostaną na chwilę zatrzymane. Najpierw upewnij się, że nie trwa rozmowa ani timer.')))return;
 updateBusy=true;button.disabled=true;
 try{
  const result=await api(target?'/api/updates/install':'/api/updates/check',target?{version:target}:{prereleases:$('#update-prereleases')?.checked===true});
  state.updates=result.updates;render({background:true});
  if(target)toast(uiT('Aktualizacja została zlecona. Panel połączy się ponownie po restarcie usług.'));
 }catch(error){toast(error.code?updateMessage(error.code):error.message);}
 finally{updateBusy=false;if(button.isConnected)button.disabled=false;}
});


function haSpeakerModeNotice(backend){
 if(!backend.mcp_configured||!state.speakers.some(speaker=>speaker.standalone))return '';
 return uiH`<p>Połączenie MCP jest wspólne. Głośniki przygotowane bez HA połączysz przez mapowanie pokoi.</p><a class="text-button" href="#speech" data-open-local-rooms>Przejdź do mapowania pokoi ↗</a>`;
}
$('#main').addEventListener('click',event=>{if(event.target.closest('[data-open-local-rooms]')){settingsSections.speech='rooms';if(page==='speech')render();}});


function reconcileSpeakerModeDrafts(previous,fresh){
 const prior=new Map((previous?.speakers||[]).map(speaker=>[speaker.speaker_id,speaker.standalone]));
 for(const speaker of fresh.speakers||[])if(prior.get(speaker.speaker_id)===true&&speaker.standalone===false)setupStandaloneChoices.delete(speaker.speaker_id);
}
