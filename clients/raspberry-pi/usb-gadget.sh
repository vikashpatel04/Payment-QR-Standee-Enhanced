#!/usr/bin/env bash
# Offers this Raspberry Pi to the PC as a USB serial port, so Counter Pay reaches it over the USB
# cable. Installed by `install.sh --usb` and run at every boot by counterpay-usb-gadget.service.
#
# It asks for USB full speed (12 Mbit/s), not high speed (480): far more forgiving of hand-soldered
# data wires and poor cables, and plenty for screens of a few KB.
#
#   counterpay-usb-gadget start | stop
set -euo pipefail

G=/sys/kernel/config/usb_gadget/counterpay

start() {
  local udc
  udc="$(ls /sys/class/udc 2>/dev/null | head -1 || true)"
  if [ -z "$udc" ]; then
    echo "No USB device controller: is dtoverlay=dwc2,dr_mode=peripheral in /boot/firmware/config.txt?"
    exit 1
  fi
  modprobe -r g_serial 2>/dev/null || true # The kernel's own serial gadget would hold the port.
  modprobe libcomposite
  mountpoint -q /sys/kernel/config || mount -t configfs none /sys/kernel/config
  [ -d "$G" ] && stop
  mkdir -p "$G"
  echo full-speed > "$G/max_speed"
  # The Linux serial gadget's ids, which Counter Pay looks for and Windows has a driver for.
  echo 0x0525 > "$G/idVendor"
  echo 0xa4a7 > "$G/idProduct"
  echo 0x0200 > "$G/bcdUSB"
  echo 0x02 > "$G/bDeviceClass"
  mkdir -p "$G/strings/0x409" "$G/configs/c.1/strings/0x409" "$G/functions/acm.usb0"
  # Its own serial number keeps the same COM port whichever USB socket it is plugged into.
  tr -d '\0' < /proc/device-tree/serial-number > "$G/strings/0x409/serialnumber"
  echo "Counter Pay" > "$G/strings/0x409/manufacturer"
  echo "Counter Pay display" > "$G/strings/0x409/product"
  echo "Serial" > "$G/configs/c.1/strings/0x409/configuration"
  ln -s "$G/functions/acm.usb0" "$G/configs/c.1/"
  echo "$udc" > "$G/UDC"
}

stop() {
  [ -d "$G" ] || return 0
  echo "" > "$G/UDC" 2>/dev/null || true
  rm -f "$G/configs/c.1/acm.usb0"
  rmdir "$G/configs/c.1/strings/0x409" "$G/configs/c.1" "$G/functions/acm.usb0" "$G/strings/0x409" "$G" 2>/dev/null || true
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  *) echo "Usage: $0 start|stop"; exit 1 ;;
esac
