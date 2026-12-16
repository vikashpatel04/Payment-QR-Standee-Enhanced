# Counter Pay display for Raspberry Pi

Turns a Raspberry Pi with a Waveshare e-Paper HAT into a Counter Pay customer display: a standee that shows the exact amount's QR when the cashier presses F9. It works over the shop Wi-Fi, or over USB when the Pi runs as a USB gadget. It is a single Python file with no packages beyond what Raspberry Pi OS provides.

Tested hardware: Raspberry Pi Zero 2 W (Raspberry Pi OS based on Debian 13) with a Waveshare 2.13" e-Paper HAT, driver `epd2in13b_V4`: each screen takes about 4.5 seconds. Any panel with a driver in Waveshare's [Python library](https://github.com/waveshareteam/e-Paper/tree/master/RaspberryPi_JetsonNano/python/lib/waveshare_epd) should work.

## Set it up

You need a Raspberry Pi with Wi-Fi (a Pi Zero 2 W is plenty), a microSD card, a Waveshare e-Paper HAT and a power supply.

In Counter Pay, open **Displays → Add display → Raspberry Pi display** and follow the three steps on screen:

1. **Prepare the SD card** with [Raspberry Pi Imager](https://www.raspberrypi.com/software/): Raspberry Pi OS Lite, hostname `counterpay`, a username and password, the shop Wi-Fi, SSH on.
2. **Start the Pi** and wait two minutes.
3. Type the password and press **Set up my Pi**.

<img src="../../docs/media/pi-setup.png" alt="The three steps in Counter Pay, ending with the Set up my Pi button" width="480">

Counter Pay installs everything, restarts the Pi if it needs to, and connects the display by itself. It takes a few minutes. If something interrupts it, press **Try again**: it continues where it stopped.

A first-generation Pi Zero needs the 32-bit Raspberry Pi OS Lite.

## Install by hand

The same installer, without the app. On the Counter Pay PC, open PowerShell, run `ssh <username>@counterpay.local`, then:

```bash
curl -fsSL <folder>/install.sh | bash -s -- --from <folder> --panel epd2in13_V4 --rotation 90
```

`<folder>` is the web address of this folder at the release you are using: `https://raw.githubusercontent.com/<owner>/<repository>/v<version>/clients/raspberry-pi`. If it ends with "Restart the Pi now", run `sudo reboot` and wait a minute. The panel then shows a 6-digit code: pair it (below).

- `--panel` is Waveshare's driver for your panel: `epd2in13_V4` (2.13" black and white), `epd2in13b_V4` (2.13" with red), `epd4in2_V2`, `epd7in5_V2`… The installer lists the others if the name is wrong. The model is printed on the back of the panel or its HAT.
- `--rotation 90` for a panel standing upright like a standee, `0` for wide.
- `--usb` if the Pi is plugged into the PC by a USB data cable.

### With the files already on the Pi

Copy this folder to the Pi (`scp -r clients/raspberry-pi <user>@<pi-name>.local:counterpay-display` from the PC), or clone the repository there, then run the installer from it:

```bash
bash counterpay-display/install.sh --panel epd2in13_V4 --rotation 90
```

## Pair it with Counter Pay

**Set up my Pi** does this for you. After installing by hand: open **Displays → Add display → Raspberry Pi display**, pick the Pi in the list, type the code from the panel, and press **Pair**. If the Pi isn't listed (some routers block the PC's search), press **Already set up? Enter its code** and type the address shown under the code.

From then on the display shows only what that PC sends: nobody else on the network can put a QR on it.

**How fast:** every screen change, including a new amount, appears after one full refresh: about 4.5 seconds on the tested 2.13" HAT, about 2 seconds on black-and-white panels with `epd2in13_V4`, and up to 15 seconds on some three-colour panels.

## Over USB instead of Wi-Fi

A Pi Zero can be a USB device, so one cable to the PC carries both power and data. Choose **USB cable** in **Set up my Pi**, or add `--usb` when installing by hand. Use the Pi's socket marked **USB** (not PWR) and a cable that carries data.

In Counter Pay it is a **USB E-ink display**, with the port on **Find it automatically**. The display keeps listening on Wi-Fi as well.

The link runs at USB full speed (12 Mbit/s) on purpose: it keeps working over hand-soldered data wires and poor cables where high speed fails with "USB device not recognized" (Code 43).

## Everyday

| | |
| --- | --- |
| Status and log | `systemctl status counterpay-display`, `journalctl -u counterpay-display -f` |
| Pair with another PC | `python3 ~/.local/share/counterpay-display/counterpay_display.py --reset && pkill -f counterpay_display.py` (it restarts by itself with a new code), or press **Remove** on the display in Counter Pay, which makes it forget the PC |
| Update | Press **Set up my Pi** again with the same details. Or copy the new `counterpay_display.py` over `~/.local/share/counterpay-display/counterpay_display.py`, then `pkill -f counterpay_display.py`: it restarts by itself, no sudo needed. |
| Change panel or rotation | **Set up my Pi** again with the new choice, or `install.sh` with the new options |
| Uninstall | `sudo systemctl disable --now counterpay-display counterpay-usb-gadget; sudo rm -f /etc/systemd/system/counterpay-*.service /usr/local/sbin/counterpay-usb-gadget; rm -rf ~/.local/share/counterpay-display ~/.config/counterpay-display` |

**"GPIO busy"** in the log means another program has the panel. Stop it (for example an older dashboard script), then `sudo systemctl restart counterpay-display`.

## Try it without a Pi

```bash
python3 counterpay_display.py --panel mock
```

Frames arrive as `.pbm` images in `counterpay-frames/`, and the pairing code is printed. The protocol is described in [docs/DISPLAY-PROTOCOL.md](../../docs/DISPLAY-PROTOCOL.md).
