#!/usr/bin/env bash
# Ferme depuis Internet les ports publiés par Docker que UFW ne voit pas
# (Docker écrit ses propres règles iptables et contourne UFW).
# À lancer APRÈS l'installation de Coolify ET après avoir servi Coolify sur https://admin.<domaine>.
#   sudo bash pare_feu_docker.sh <interface_publique>     (souvent eth0 ; voir : ip -br addr)
# Installe une unité systemd pour réappliquer les règles à chaque démarrage de Docker.
set -euo pipefail
IFACE="${1:?usage: pare_feu_docker.sh <interface_publique, ex. eth0>}"
[[ $EUID -eq 0 ]] || { echo "À lancer en root (sudo)."; exit 1; }

cat > /usr/local/sbin/plein-carbu-docker-user.sh <<EOF
#!/usr/bin/env bash
# Ports internes à ne jamais exposer : tableau de bord Coolify (8000), temps réel (6001, 6002),
# tableau de bord Traefik (8080), PostgreSQL (5432).
set -e
for ipt in iptables ip6tables; do
  \$ipt -L DOCKER-USER -n >/dev/null 2>&1 || continue   # pas de chaîne Docker pour ce protocole
  \$ipt -N PLEIN_CARBU 2>/dev/null || \$ipt -F PLEIN_CARBU
  for p in 8000 6001 6002 8080 5432; do
    \$ipt -A PLEIN_CARBU -i $IFACE -p tcp -m conntrack --ctorigdstport \$p --ctdir ORIGINAL -j DROP
  done
  \$ipt -A PLEIN_CARBU -j RETURN
  \$ipt -C DOCKER-USER -j PLEIN_CARBU 2>/dev/null || \$ipt -I DOCKER-USER 1 -j PLEIN_CARBU
done
EOF
chmod 750 /usr/local/sbin/plein-carbu-docker-user.sh

cat > /etc/systemd/system/plein-carbu-docker-user.service <<'EOF'
[Unit]
Description=Ferme les ports internes de Docker depuis Internet
After=docker.service
Requires=docker.service
PartOf=docker.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/plein-carbu-docker-user.sh
RemainAfterExit=yes

[Install]
WantedBy=docker.service
EOF
systemctl daemon-reload
systemctl enable --now plein-carbu-docker-user.service
iptables -L PLEIN_CARBU -n --line-numbers
echo "OK. Vérifiez depuis l'extérieur avec deploiement/serveur/verifier_exposition.sh"
