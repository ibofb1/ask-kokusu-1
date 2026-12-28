#!/usr/bin/env bash
# Run only in your own authenticated Google Cloud Shell. Never paste credentials into chat.
set -euo pipefail
umask 077
PROJECT=ask-kokusu-ibosu-2026
APP_ID=1:39207543794:android:2bca9689adc39f7fc0816b
PACKAGE=com.askkokusu.app
SUPABASE_PROJECT=fofpmzbkgpuwaeuwadqq
ACCOUNT_ID=ask-kokusu-notifier
ACCOUNT="$ACCOUNT_ID@$PROJECT.iam.gserviceaccount.com"
ROLE_ID=askKokusuFcmSender
ROLE="projects/$PROJECT/roles/$ROLE_ID"
WORK="$(mktemp -d)"
KEY_ID=""
SAVED=0
cleanup(){
  if [[ "$SAVED" == 0 && -n "$KEY_ID" ]]; then
    echo "Kurulum tamamlanmadı; yalnızca bu işlemde oluşturulan anahtar iptal ediliyor."
    gcloud iam service-accounts keys delete "$KEY_ID" --iam-account="$ACCOUNT" --project="$PROJECT" --quiet >/dev/null 2>&1 || echo "DİKKAT: Yeni anahtarı Google Cloud'dan elle iptal et: $KEY_ID"
  fi
  rm -rf "$WORK"
  unset SUPABASE_ACCESS_TOKEN
}
trap cleanup EXIT
echo "Google Cloud: $PROJECT; Supabase: $SUPABASE_PROJECT"
echo "Yalnızca cloudmessaging.messages.create yetkisi olan bir servis hesabı hazırlanacak. Faturalandırma değişmeyecek."
read -r -p 'Devam etmek için EVET yaz: ' answer
[[ "$answer" == EVET ]] || exit 1
command -v gcloud >/dev/null
command -v python3 >/dev/null
gcloud projects describe "$PROJECT" --format='value(projectId)' | grep -Fxq "$PROJECT"
# Always read a fresh token; do not use a previous shell's possibly revoked token.
unset SUPABASE_ACCESS_TOKEN
echo 'Yeni, yalnızca bu projeye ait Edge function secrets izni olan geçici Supabase tokenını buraya yapıştır.'
echo 'Token yazarken terminalde görünmeyecek. Enter tuşuna bas.'
read -r -s -p 'Supabase access token: ' SUPABASE_ACCESS_TOKEN
printf '\n'
export SUPABASE_ACCESS_TOKEN
# Call the official Management API directly. Older CLI builds reject scoped
# sbp_fc tokens even though the API accepts them.
supabase_secrets(){
  python3 - "$1" "$SUPABASE_PROJECT" "$WORK" <<'PY'
import json,os,pathlib,re,sys,urllib.error,urllib.request
mode,project,work=sys.argv[1:]
token=os.environ.get('SUPABASE_ACCESS_TOKEN','').strip()
if not re.fullmatch(r'sbp_[A-Za-z0-9_-]{20,160}',token):
    sys.exit('Token boş veya hatalı biçimde. Yeni Supabase erişim tokenını yapıştır.')
if project!='fofpmzbkgpuwaeuwadqq':
    sys.exit('Yanlış Supabase projesi.')
url=f'https://api.supabase.com/v1/projects/{project}/secrets'
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
opener=urllib.request.build_opener(NoRedirect())
def call(method='GET',payload=None):
    request=urllib.request.Request(
        url,method=method,
        headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'},
        data=json.dumps(payload).encode() if payload is not None else None
    )
    try:
        with opener.open(request,timeout=30) as response:
            body=response.read()
            return json.loads(body) if body else None
    except urllib.error.HTTPError as error:
        # Error response bodies and authorization headers are deliberately not printed.
        sys.exit(f'Supabase HTTP {error.code}. 401: tokenı kontrol et. 403: proje/Edge function secrets izinlerini kontrol et.')
    except (urllib.error.URLError,TimeoutError):
        sys.exit('Supabase bağlantısı kurulamadı. Lütfen tekrar dene.')
names={'FCM_SERVICE_ACCOUNT_JSON','FCM_ANDROID_API_KEY'}
if mode=='check':
    entries=call()
    if not isinstance(entries,list):
        sys.exit('Supabase beklenmeyen yanıt verdi; işlem durduruldu.')
    existing={entry.get('name') for entry in entries}
    if names & existing:
        sys.exit('FCM yapılandırması zaten kısmen veya tamamen mevcut. Yeniden anahtar oluşturmadan önce kontrol etmeliyiz.')
    print('Supabase erişimi doğrulandı.')
elif mode=='upload':
    entries=json.loads((pathlib.Path(work)/'fcm-secrets.json').read_text())
    assert {entry['name'] for entry in entries}==names and len(entries)==2
    call('POST',entries)
    print('Supabase iki FCM ayarını kabul etti.')
elif mode=='verify':
    entries=call()
    if not isinstance(entries,list) or not names <= {entry.get('name') for entry in entries}:
        sys.exit('FCM ayarlarının ikisi de görünmüyor; kontrol gerekiyor.')
    print('İki FCM ayarı da doğru projede doğrulandı.')
else:
    sys.exit('Geçersiz işlem.')
PY
}
supabase_secrets check
# Google's management API returns the public Android application configuration.
curl --fail --silent --show-error -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  "https://firebase.googleapis.com/v1beta1/projects/$PROJECT/androidApps/$APP_ID/config" > "$WORK/android-config-response.json"
python3 - "$WORK" "$PROJECT" "$APP_ID" "$PACKAGE" <<'PY'
import base64,json,pathlib,re,sys
work=pathlib.Path(sys.argv[1]);project,app_id,package=sys.argv[2:]
config=json.loads(base64.b64decode(json.loads((work/'android-config-response.json').read_text())['configFileContents']))
assert config['project_info']['project_id']==project
client=next(c for c in config['client'] if c['client_info']['mobilesdk_app_id']==app_id and c['client_info']['android_client_info']['package_name']==package)
key=client['api_key'][0]['current_key']
assert re.fullmatch(r'AIza[A-Za-z0-9_-]{30,60}',key)
(work/'android-public-key').write_text(key)
PY
if ! gcloud iam roles describe "$ROLE_ID" --project="$PROJECT" --format=json > "$WORK/role.json" 2>/dev/null; then
  gcloud iam roles create "$ROLE_ID" --project="$PROJECT" --title="Ask Kokusu FCM Sender" --permissions=cloudmessaging.messages.create --stage=GA --quiet >/dev/null
  gcloud iam roles describe "$ROLE_ID" --project="$PROJECT" --format=json > "$WORK/role.json"
fi
python3 - "$WORK/role.json" <<'PY'
import json,sys
role=json.load(open(sys.argv[1]))
assert set(role['includedPermissions'])=={'cloudmessaging.messages.create'},'Existing role has unexpected permissions; aborting.'
PY
if ! gcloud iam service-accounts describe "$ACCOUNT" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$ACCOUNT_ID" --project="$PROJECT" --display-name="Ask Kokusu FCM Sender" --quiet >/dev/null
fi
gcloud projects get-iam-policy "$PROJECT" --format=json > "$WORK/iam.json"
python3 - "$WORK/iam.json" "$ACCOUNT" "$ROLE" <<'PY'
import json,sys
policy=json.load(open(sys.argv[1]));member='serviceAccount:'+sys.argv[2];role=sys.argv[3]
assert all(b['role']==role for b in policy.get('bindings',[]) if member in b.get('members',[])),'Existing account has unexpected permissions; aborting.'
PY
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$ACCOUNT" --role="$ROLE" --condition=None --quiet >/dev/null
gcloud iam service-accounts keys create "$WORK/fcm-service-key.json" --iam-account="$ACCOUNT" --project="$PROJECT" --quiet >/dev/null
KEY_ID="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["private_key_id"])' "$WORK/fcm-service-key.json")"
python3 - "$WORK" "$PROJECT" "$ACCOUNT" <<'PY'
import json,pathlib,sys
work=pathlib.Path(sys.argv[1]);project,account=sys.argv[2:]
key=json.loads((work/'fcm-service-key.json').read_text())
assert key['project_id']==project and key['client_email']==account
compact=json.dumps(key,separators=(',',':'))
(work/'fcm-secrets.json').write_text(json.dumps([
    {'name':'FCM_SERVICE_ACCOUNT_JSON','value':compact},
    {'name':'FCM_ANDROID_API_KEY','value':(work/'android-public-key').read_text()}
]))
PY
# No key is printed, committed, uploaded to chat, or included in an APK.
supabase_secrets upload
SAVED=1
supabase_secrets verify
echo "FCM sunucu anahtarı ve Android yapılandırması ilgili Supabase projesine kaydedildi."
echo "Artık yeni Android uygulamasını açıp Bildirimleri Aç'a bas. Kullanımdan sonra geçici Supabase access tokenını iptal et."
