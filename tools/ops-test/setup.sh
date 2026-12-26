# deploy/mmo-ops 시험용 일회용 컨테이너 준비 (README.md)
set -e
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq && apt-get install -y -qq openssh-server git curl python3-minimal openssl >/dev/null
useradd -m -s /bin/bash mmo
install -m 755 /src/deploy/mmo-ops /usr/local/bin/mmo-ops
mkdir -p /usr/local/lib/mmo-ops && ln -s /usr/local/bin/mmo-ops /usr/local/lib/mmo-ops/pre-receive
openssl genrsa -out /root/sign.key 2048 2>/dev/null; openssl rsa -in /root/sign.key -pubout -out /usr/local/lib/mmo-ops/pc_sign.pub 2>/dev/null; cp /usr/local/lib/mmo-ops/pc_sign.pub /root/sign.pub
# 가짜 docker: 부른 말을 적기만
cat >/usr/bin/docker <<'E'
#!/bin/bash
echo "docker $*" >>/tmp/docker.calls
case "$*" in *PROTOCOL*) echo "PROTOCOL_VERSION = 172";; *pg_dump*) echo PGDMPxx;; *pg_restore*) cat >/tmp/restored; [ ! -e /tmp/restore_bad ];; *psql*) echo "row";; "inspect"*) echo "/x restarts=0";; "ps"*) echo "mmo-prod-server-1 Up";; "logs"*) echo "log line";; *" up -d"*) sleep "$(cat /tmp/slow 2>/dev/null || echo 0)";; esac
E
chmod 755 /usr/bin/docker; touch /tmp/docker.calls; chmod 666 /tmp/docker.calls
# /health 만 대답하는 서버
mkdir -p /w && echo '{"ok":true}' >/w/health
(cd /w && python3 -m http.server 80 >/dev/null 2>&1 &)
mkdir -p /opt/mmo && chown mmo /opt/mmo
su mmo -c '
cd /opt/mmo && git init -q -b main && git config receive.denyCurrentBranch updateInstead
printf "SECRET=1\nAPP_VERSION=old\n" >.env
mkdir -p ~/.ssh && chmod 700 ~/.ssh'
for u in gate owner; do ssh-keygen -q -t ed25519 -N '' -f /root/$u; done
{ echo "command=\"/usr/local/bin/mmo-ops\",restrict $(cat /root/gate.pub)"; cat /root/owner.pub; } >/home/mmo/.ssh/authorized_keys
chown mmo /home/mmo/.ssh/authorized_keys; chmod 600 /home/mmo/.ssh/authorized_keys
mkdir -p /run/sshd; /usr/sbin/sshd
echo ready
