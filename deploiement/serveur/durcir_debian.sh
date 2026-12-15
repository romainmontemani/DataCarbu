#!/usr/bin/env bash
# Durcissement d'un VPS Debian 13 neuf, AVANT l'installation de Coolify.
# À lancer UNE fois, en root, sur le serveur :
#   sudo bash durcir_debian.sh <nom_utilisateur> "<clé publique SSH, ex. ssh-ed25519 AAAA... prenom@poste>"
# Le script ne contient aucune adresse ni aucun secret.
set -euo pipefail

UTIL="${1:?usage: durcir_debian.sh <utilisateur> \"<clé publique ssh>\"}"
CLE="${2:?clé publique SSH manquante}"
[[ $EUID -eq 0 ]] || { echo "À lancer en root (sudo)."; exit 1; }
[[ "$CLE" =~ ^(ssh-ed25519|ecdsa-sha2-nistp256|ssh-rsa)\  ]] || { echo "Clé publique invalide."; exit 1; }

echo "== 1. Paquets et mises à jour"
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get -y full-upgrade
DEBIAN_FRONTEND=noninteractive apt-get -y install sudo ufw fail2ban unattended-upgrades apt-listchanges curl ca-certificates

echo "== 2. Utilisateur non root avec sudo, connexion par clé"
id "$UTIL" &>/dev/null || adduser --disabled-password --gecos "" "$UTIL"
usermod -aG sudo "$UTIL"
install -d -m 700 -o "$UTIL" -g "$UTIL" "/home/$UTIL/.ssh"
grep -qxF "$CLE" "/home/$UTIL/.ssh/authorized_keys" 2>/dev/null || echo "$CLE" >> "/home/$UTIL/.ssh/authorized_keys"
chown "$UTIL:$UTIL" "/home/$UTIL/.ssh/authorized_keys"; chmod 600 "/home/$UTIL/.ssh/authorized_keys"
# sudo sans mot de passe : l'utilisateur n'a pas de mot de passe (connexion par clé uniquement)
echo "$UTIL ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-$UTIL"; chmod 440 "/etc/sudoers.d/90-$UTIL"
visudo -cf "/etc/sudoers.d/90-$UTIL"

echo "== 3. SSH : clé uniquement, pas de mot de passe, root interdit depuis Internet"
cat > /etc/ssh/sshd_config.d/00-durcissement.conf <<EOF
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
PermitEmptyPasswords no
PermitRootLogin no
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
AllowTcpForwarding yes
# Coolify pilote son propre serveur en SSH root, avec sa clé, depuis le réseau Docker local.
# Root reste interdit depuis Internet.
Match Address 127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12
    PermitRootLogin prohibit-password
EOF
sshd -t
systemctl reload ssh

echo "== 4. Pare-feu de l'hôte (UFW) : 22, 80, 443 seulement"
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
# Attention : Docker contourne UFW pour les ports publiés par les conteneurs.
# Les ports de Coolify (8000, 6001, 6002, 8080) sont fermés par pare_feu_docker.sh et par
# l'Edge Network Firewall d'OVHcloud (voir le runbook, étape 2).

echo "== 5. fail2ban sur SSH (journal systemd sous Debian 13)"
cat > /etc/fail2ban/jail.d/sshd.local <<'EOF'
[sshd]
enabled  = true
backend  = systemd
maxretry = 5
findtime = 10m
bantime  = 1h
EOF
systemctl enable --now fail2ban
systemctl restart fail2ban

echo "== 6. Mises à jour de sécurité automatiques, redémarrage à 4 h 30 si nécessaire"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
cat > /etc/apt/apt.conf.d/52plein-carbu <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
EOF
systemctl enable --now unattended-upgrades

echo "== 7. Fuseau horaire de Paris"
timedatectl set-timezone Europe/Paris

echo
echo "TERMINÉ. AVANT de fermer cette session root :"
echo "  1. ouvrez un AUTRE terminal :  ssh $UTIL@<ip_du_vps>   (doit fonctionner sans mot de passe)"
echo "  2. vérifiez :                  sudo -v && sudo ufw status && sudo fail2ban-client status sshd"
echo "  3. vérifiez que root est refusé : ssh root@<ip_du_vps>   (doit échouer)"
