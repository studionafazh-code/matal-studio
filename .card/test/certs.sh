#!/bin/sh
# Test-only certificate and settings, made fresh on this machine and never committed. A real iPhone refuses a card signed with it.
set -e; cd "$(dirname "$0")/.."; D=test/.cert; [ -s server/.dev.vars.trial ] && exit 0; mkdir -p $D; umask 077
openssl req -x509 -newkey rsa:2048 -nodes -keyout $D/ca.key -out $D/ca.pem -days 3650 -subj "/CN=Matal TEST authority" 2>/dev/null
openssl req -newkey rsa:2048 -nodes -keyout $D/pass.key -out $D/pass.csr -subj "/UID=pass.gd.work.matal-studio.card/CN=Pass Type ID: pass.gd.work.matal-studio.card/OU=TESTTEAM01/O=Matal TEST/C=EG" 2>/dev/null
openssl x509 -req -in $D/pass.csr -CA $D/ca.pem -CAkey $D/ca.key -CAcreateserial -days ${DAYS:-365} -out $D/pass.pem 2>/dev/null
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out $D/google.key 2>/dev/null
node -e '
const f=require("fs"),r=n=>f.readFileSync("test/.cert/"+n,"utf8"),q=JSON.stringify,o={APPLE_CERT:r("pass.pem"),APPLE_KEY:r("pass.key"),APPLE_WWDR:r("ca.pem"),GOOGLE_ISSUER:"3388000000000000000"};
let s=Object.entries(o).map(([k,v])=>k+"="+q(v)).join("\n");s+="\nGOOGLE_KEY=\x27"+q({client_email:"test@matal-card.iam.gserviceaccount.com",private_key_id:"t1",private_key:r("google.key").replace(/\n/g,"|")}).replace(/\|/g,"\\n")+"\x27\n";
s+="WALLETS=\"apple google\"\nWALLET_URL=\"http://127.0.0.1:8899/api/wallet\"\nCARD_HOME=\"http://127.0.0.1:8899/card\"\nAPNS_URL=\"http://127.0.0.1:54997\"\nGOOGLE_API_URL=\"http://127.0.0.1:54997/g\"\nGOOGLE_TOKEN_URL=\"http://127.0.0.1:54997/token\"\n";
f.writeFileSync("server/.dev.vars.trial",s)'
