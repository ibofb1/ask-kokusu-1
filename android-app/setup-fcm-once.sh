#!/usr/bin/env bash
# Run in your own authenticated Google Cloud Shell. One-time setup code, no Supabase PAT.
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
UPLOADING=0
CODE="${1:-}"
[[ "$CODE" =~ ^[a-f0-9]{64}$ ]] || { echo 'Tek kullanımlık kurulum kodu eksik.'; exit 1; }
export ASK_SETUP_CODE="$CODE"
unset CODE
cleanup(){
  if [[ "$SAVED" == 0 && "$UPLOADING" == 0 && -n "$KEY_ID" ]]; then
    gcloud iam service-accounts keys delete "$KEY_ID" --iam-account="$ACCOUNT" --project="$PROJECT" --quiet >/dev/null 2>&1 || echo "Yeni anahtar iptal edilemedi: $KEY_ID"
  elif [[ "$SAVED" == 0 && "$UPLOADING" == 1 ]]; then
    echo "Yanıt belirsiz; olası başarılı kurulumu bozmamak için anahtarı korudum. Anahtar kimliği: $KEY_ID"
  fi
  rm -rf "$WORK"
  unset ASK_SETUP_CODE
}
trap cleanup EXIT
echo "Aşk Kokusu: yalnızca bildirim gönderme yetkisi, mevcut ücretsiz proje."
command -v gcloud >/dev/null
command -v python3 >/dev/null
gcloud projects describe "$PROJECT" --format='value(projectId)' | grep -Fxq "$PROJECT"
setup_request(){
  python3 - "$1" "$WORK" <<'PYTHON'
import json,os,pathlib,sys,urllib.error,urllib.request
action,work=sys.argv[1:]
payload={"action":action}
if action=="save":
    p=pathlib.Path(work)
    payload.update(service=json.loads((p/'fcm-service-key.json').read_text()),api_key=(p/'android-public-key').read_text())
url="https://fofpmzbkgpuwaeuwadqq.supabase.co/functions/v1/fcm-setup"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
req=urllib.request.Request(url,data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+os.environ['ASK_SETUP_CODE'],"Content-Type":"application/json"},method="POST")
try:
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=70) as resp:
        data=json.loads(resp.read())
        print(data.get('state','unknown'))
except urllib.error.HTTPError as e:
    # Report only a server-generated safe diagnostic (the JSON contains no secrets).
    try: body=json.loads(e.read())
    except Exception: body={}
    step=body.get("step")
    reason=body.get("reason")
    status=body.get("http_status")
    if step in ("oauth","fcm") and isinstance(reason,str) and __import__("re").fullmatch(r"[a-z_0-9]{1,40}",reason) and isinstance(status,int):
        print(f"GOOGLE-{step}-{status}-{reason}")
    else:
        print("HTTP-"+str(e.code))
    sys.exit(1)
except (urllib.error.URLError,TimeoutError):
    print("unknown")
    sys.exit(1)
PYTHON
}
state="$(setup_request status)"
if [[ "$state" == completed ]]; then echo 'Bildirim bağlantısı zaten kuruldu.'; exit 0; fi
[[ "$state" == ready ]] || { echo 'Kurulum kodu geçersiz veya süresi dolmuş.'; exit 1; }
echo 'Güvenli kurulum bağlantısı hazır.'
# FCM and installation registration must be enabled. These APIs are free; billing is not changed.
enabled="$(gcloud services list --enabled --project="$PROJECT" --format='value(config.name)')"
for api in fcm.googleapis.com firebaseinstallations.googleapis.com; do
  if ! grep -Fxq "$api" <<<"$enabled"; then
    echo "Gerekli Firebase API'si açılıyor: $api"
    gcloud services enable "$api" --project="$PROJECT" --quiet
  fi
done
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
# Do not rewrite an existing unconditional binding: it has already had time to propagate.
if ! python3 - "$WORK/iam.json" "$ACCOUNT" "$ROLE" <<'PYIAM'
import json,sys
policy=json.load(open(sys.argv[1]))
sys.exit(0 if any(b['role']==sys.argv[3] and not b.get('condition') and 'serviceAccount:'+sys.argv[2] in b.get('members',[]) for b in policy.get('bindings',[])) else 1)
PYIAM
then
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$ACCOUNT" --role="$ROLE" --condition=None --quiet >/dev/null
fi
gcloud iam service-accounts keys create "$WORK/fcm-service-key.json" --iam-account="$ACCOUNT" --project="$PROJECT" --quiet >/dev/null
KEY_ID="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["private_key_id"])' "$WORK/fcm-service-key.json")"
# Google documents that new service-account keys may require 60 seconds or more.
# Wait before the first attempt and back off only on propagation/transient errors.
echo "Google yeni anahtarı etkinleştiriyor. İlk kontrol 75 saniye sonra yapılacak."
sleep 75
UPLOADING=1
result=""
for attempt in 1 2 3; do
  result="$(setup_request save)" || true
  if [[ "$result" == completed ]]; then SAVED=1; break; fi
  echo "Doğrulama sonucu: $result"
  status="$(setup_request status)" || true
  if [[ "$status" == completed ]]; then SAVED=1; break; fi
  if [[ "$status" != ready ]]; then break; fi
  case "$result" in
    GOOGLE-*-*-key_not_ready|GOOGLE-*-*-invalid_grant|GOOGLE-fcm-403-permission_denied|GOOGLE-*-*-temporary)
      if [[ "$attempt" == 3 ]]; then break; fi
      delay=$((45 * attempt))
      echo "Google izinlerinin yayılması bekleniyor: ${delay} saniye."
      sleep "$delay";;
    *) break;;
  esac
done
if [[ "$SAVED" != 1 ]]; then
  status="$(setup_request status)" || true
  if [[ "$status" == completed ]]; then SAVED=1
  elif [[ "$status" == ready && "$result" == GOOGLE-* ]]; then UPLOADING=0
  elif [[ "$status" == ready && "$result" == HTTP-422 ]]; then UPLOADING=0
  fi
fi
[[ "$SAVED" == 1 ]] || { echo "Kurulum tamamlanamadı. Hata kodu: $result (gizli anahtarı paylaşma)."; exit 1; }
echo 'BAŞARILI: Google FCM gönderim yetkisi doğrulandı ve şifreli Supabase kasasına kaydedildi.'
echo 'Android uygulamasında Bildirimler > Cihaz bildirimlerini kontrol et düğmesine bas.'
