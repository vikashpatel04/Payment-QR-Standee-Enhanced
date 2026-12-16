#!/usr/bin/env bash
# Installs the Counter Pay display on a Raspberry Pi with a Waveshare e-Paper panel and starts
# it at every boot.
#
#   ./install.sh --panel epd2in13b_V4 --rotation 90
#
# Counter Pay runs this by itself: Displays > Add display > Raspberry Pi, then Set up my Pi.
# By hand, straight from GitHub with nothing copied to the Pi first:
#
#   curl -fsSL <folder>/install.sh | bash -s -- --from <folder> --panel epd2in13_V4 --rotation 90
#
#   --panel     Waveshare driver for your panel (default epd2in13_V4). Common ones:
#               epd2in13_V4 (2.13" black and white), epd2in13b_V4 (2.13" with red),
#               epd4in2_V2 (4.2"), epd7in5_V2 (7.5").
#   --rotation  How the panel is mounted: 0 (wide) or 90 (tall, like a standee). Default 0.
#   --usb       The Pi is plugged into the PC's USB (its USB port, not PWR): the PC reaches it
#               over that cable. Wi-Fi keeps working too.
#   --from      Web address of this folder: the display's files are downloaded from there
#               instead of being taken from beside this script.
set -euo pipefail

PANEL=epd2in13_V4
ROTATION=0
FROM=""
USB=no
while [ $# -gt 0 ]; do
  case "$1" in
    --panel) PANEL="$2"; shift 2 ;;
    --rotation) ROTATION="$2"; shift 2 ;;
    --from) FROM="${2%/}"; shift 2 ;;
    --usb) USB=yes; shift ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
done

HERE="$(cd "$(dirname "$0")" && pwd)"
USER_NAME="$(id -un)"
# In the user's home, so updating it later needs no sudo: copy the new file and restart.
DEST="$HOME/.local/share/counterpay-display"
REBOOT=no

# Puts one of this folder's files at $2, from the web address or from beside this script.
fetch() {
  if [ -n "$FROM" ]; then
    curl -fsSL "$FROM/$1" -o "$2.new"
    mv "$2.new" "$2"
  elif [ -f "$HERE/$1" ]; then
    install -m 755 "$HERE/$1" "$2"
  else
    echo "$1 isn't next to this script. Run it from the clients/raspberry-pi folder, or add --from <web address of that folder>."
    exit 1
  fi
  chmod 755 "$2"
}

echo "== 1/5 System packages"
# A Pi that has just started may still be updating itself: wait for it instead of failing.
for _ in 1 2 3; do sudo apt-get update -qq && break; sleep 15; done
sudo apt-get -o DPkg::Lock::Timeout=300 install -y -qq python3-pil python3-spidev python3-gpiozero python3-lgpio fonts-dejavu-core git curl

echo "== 2/5 SPI (the panel's connection)"
if [ ! -e /dev/spidev0.0 ]; then
  sudo raspi-config nonint do_spi 0
  # It usually appears at once; some models need a restart for it.
  for _ in 1 2 3 4 5; do [ -e /dev/spidev0.0 ] || sleep 1; done
  if [ ! -e /dev/spidev0.0 ]; then REBOOT=yes; fi
fi

echo "== 3/5 Waveshare panel driver"
LIB=""
for candidate in "$HOME/e-Paper/RaspberryPi_JetsonNano/python/lib" "$DEST/waveshare/RaspberryPi_JetsonNano/python/lib"; do
  if [ -d "$candidate/waveshare_epd" ]; then LIB="$candidate"; break; fi
done
if [ -z "$LIB" ]; then
  # Only the driver folder of Waveshare's large repository.
  rm -rf "$DEST/waveshare"
  mkdir -p "$DEST"
  git clone -q --depth 1 --filter=blob:none --sparse https://github.com/waveshareteam/e-Paper "$DEST/waveshare"
  git -C "$DEST/waveshare" sparse-checkout set RaspberryPi_JetsonNano/python/lib
  LIB="$DEST/waveshare/RaspberryPi_JetsonNano/python/lib"
fi
if [ ! -f "$LIB/waveshare_epd/$PANEL.py" ]; then
  echo "There is no driver called $PANEL. These are available:"
  ls "$LIB/waveshare_epd" | grep '^epd' | sed 's/\.py$//' | tr '\n' ' '
  echo
  exit 1
fi
echo "Using $LIB"

echo "== 4/5 Counter Pay display"
mkdir -p "$DEST"
fetch counterpay_display.py "$DEST/counterpay_display.py"
# The first version installed here; nothing of it is needed any more.
if [ -d /opt/counterpay-display ]; then sudo rm -rf /opt/counterpay-display; fi

echo "== 5/5 Start at boot"
if pgrep -f payment_dashboard.py >/dev/null 2>&1; then
  echo "Another program (payment_dashboard.py) is using the panel. Stopping it."
  pkill -f payment_dashboard.py || true
fi
sudo tee /etc/systemd/system/counterpay-display.service >/dev/null <<EOF
[Unit]
Description=Counter Pay display
After=network-online.target
Wants=network-online.target

[Service]
User=$USER_NAME
WorkingDirectory=$DEST
ExecStart=/usr/bin/python3 $DEST/counterpay_display.py --panel $PANEL --rotation $ROTATION --waveshare-lib $LIB
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
if [ "$USB" = yes ]; then
  fetch usb-gadget.sh "$DEST/usb-gadget.sh"
  sudo install -m 755 "$DEST/usb-gadget.sh" /usr/local/sbin/counterpay-usb-gadget
  sudo tee /etc/systemd/system/counterpay-usb-gadget.service >/dev/null <<EOF
[Unit]
Description=Counter Pay USB serial link
Before=counterpay-display.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/counterpay-usb-gadget start
ExecStop=/usr/local/sbin/counterpay-usb-gadget stop

[Install]
WantedBy=multi-user.target
EOF
  if [ -f /etc/modules ]; then
    sudo sed -i 's/^g_serial$/# g_serial (replaced by counterpay-usb-gadget.service)/' /etc/modules
  fi
  BOOT=/boot/firmware/config.txt
  if [ ! -f "$BOOT" ]; then BOOT=/boot/config.txt; fi
  if ! grep -q '^dtoverlay=dwc2,dr_mode=peripheral' "$BOOT"; then
    # Under its own [all]: the file may end inside a section for another model.
    printf '\n[all]\ndtoverlay=dwc2,dr_mode=peripheral\n' | sudo tee -a "$BOOT" >/dev/null
    REBOOT=yes
  fi
fi

sudo systemctl daemon-reload
sudo systemctl enable counterpay-display >/dev/null
if [ "$USB" = yes ]; then sudo systemctl enable counterpay-usb-gadget >/dev/null; fi

if [ "$REBOOT" = yes ]; then
  echo
  echo "Restart the Pi now (sudo reboot). The display starts by itself afterwards."
else
  if [ "$USB" = yes ]; then
    sudo systemctl stop counterpay-display # It holds the USB port open.
    sudo systemctl restart counterpay-usb-gadget
  fi
  sudo systemctl restart counterpay-display
  sleep 8
  if systemctl is-active --quiet counterpay-display && [ "$(systemctl show -p NRestarts --value counterpay-display)" = 0 ]; then
    echo
    echo "Done. The panel shows a 6-digit code: in Counter Pay, open Displays > Add display."
  else
    echo
    echo "The display program could not start. Its log:"
    journalctl -u counterpay-display -n 25 --no-pager || true
    echo
    echo "Programs that may be holding the panel:"
    ps -eo pid,user,cmd | grep -iE 'python|epd|pwnagotchi' | grep -v -e grep -e counterpay_display || echo "  (none found)"
    exit 1
  fi
fi
