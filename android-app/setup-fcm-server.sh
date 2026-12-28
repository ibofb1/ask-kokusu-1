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
command -v npx >/dev/null
gcloud projects describe "$PROJECT" --format='value(projectId)' | grep -Fxq "$PROJECT"
if [[ -z "${SUPABASE_ACCESS_TOKEN:-}" ]]; then
  echo 'Supabase kullanıcı hesabında oluşturduğun geçici erişim tokenını terminale gir. Terminal değeri göstermeyecek.'
  read -r -s -p 'Supabase access token: ' SUPABASE_ACCESS_TOKEN
  printf '\n'
  export SUPABASE_ACCESS_TOKEN
fi
# Verify access before creating a service-account key.
npx -y supabase@latest secrets list --project-ref "$SUPABASE_PROJECT" >/dev/null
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
assert "'" not in compact
(work/'fcm.env').write_text("FCM_SERVICE_ACCOUNT_JSON='"+compact+"'\nFCM_ANDROID_API_KEY="+(work/'android-public-key').read_text()+"\n")
PY
# No key is printed, committed, uploaded to chat, or included in an APK.
npx -y supabase@latest secrets set --env-file "$WORK/fcm.env" --project-ref "$SUPABASE_PROJECT" --yes >/dev/null
SAVED=1
echo "FCM sunucu anahtarı ve Android yapılandırması ilgili Supabase projesine kaydedildi."
echo "Artık yeni Android uygulamasını açıp Bildirimleri Aç'a bas. Kullanımdan sonra geçici Supabase access tokenını iptal et."
