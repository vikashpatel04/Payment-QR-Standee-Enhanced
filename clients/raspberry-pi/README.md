# Counter Pay display for Raspberry Pi

Turns a Raspberry Pi with a Waveshare e-Paper HAT into a Counter Pay customer display: a standee that shows the exact amount's QR when the cashier presses F9. It works over the shop Wi-Fi, or over USB when the Pi runs as a USB gadget. It is a single Python file with no packages beyond what Raspberry Pi OS provides.

Tested hardware: Raspberry Pi Zero 2 W (Raspberry Pi OS based on Debian 13) with a Waveshare 2.13" e-Paper HAT, driver `epd2in13b_V4`: each screen takes about 4.5 seconds. Any panel with a driver in Waveshare's [Python library](https://github.com/waveshareteam/e-Paper/tree/master/RaspberryPi_JetsonNano/python/lib/waveshare_epd) should work.

## Install, from a new Raspberry Pi

You need a Raspberry Pi with Wi-Fi (a Pi Zero 2 W is plenty), a microSD card, a Waveshare e-Paper HAT and a power supply. Counter Pay shows these same steps, with the install command filled in for your panel, under **Displays → Add display → Wi-Fi E-ink display → Setting up a new Raspberry Pi?**

1. **Prepare the SD card.** On any PC, install [Raspberry Pi Imager](https://www.raspberrypi.com/software/) and pick your Pi model. For the operating system choose **Raspberry Pi OS Lite (64-bit)**, under *Raspberry Pi OS (other)* (a first-generation Pi Zero needs the 32-bit one). When Imager offers to customise the settings, set:
   - hostname `counterpay`
   - a username and password
   - the shop Wi-Fi name and password (the same network as the Counter Pay PC), and your country
   - SSH turned on, with password login

   Then write the card.
2. **Start the Pi.** Plug the HAT onto the 40-pin header, put the card in, and power the Pi from its **PWR** port. The first start takes about two minutes.
3. **Connect to it.** On the Counter Pay PC, open PowerShell and run `ssh <username>@counterpay.local`. Type `yes` the first time, then the password.
4. **Install.** Paste the command Counter Pay shows for your panel. It has this shape, where `<folder>` is the web address of this folder at the release you are using (`https://raw.githubusercontent.com/<owner>/<repository>/v<version>/clients/raspberry-pi`):

   ```bash
   curl -fsSL <folder>/install.sh | bash -s -- --from <folder> --panel epd2in13_V4 --rotation 90
   ```

   If it says SPI was turned on, run `sudo reboot` and wait a minute.

The panel then shows **Counter Pay** with a 6-digit code: pair it (below).

- `--panel` is Waveshare's driver for your panel: `epd2in13_V4` (2.13" black and white), `epd2in13b_V4` (2.13" with red), `epd4in2_V2`, `epd7in5_V2`… The installer lists the others if the name is wrong. The model is printed on the back of the panel or its HAT.
- `--rotation 90` for a panel standing upright like a standee, `0` for wide.

The installer installs the system packages, turns SPI on (then asks for one restart), fetches only the driver folder of Waveshare's library unless it is already in `~/e-Paper`, and starts the display at every boot.

### With the files already on the Pi

Copy this folder to the Pi (`scp -r clients/raspberry-pi <user>@<pi-name>.local:counterpay-display` from the PC), or clone the repository there, then run the installer from it:

```bash
bash counterpay-display/install.sh --panel epd2in13_V4 --rotation 90
```

## Pair it with Counter Pay

On the PC: **Displays → Add display → Wi-Fi E-ink display**. The Pi appears in the list; pick it, type the code from the panel, and press **Pair**. From then on the display shows only what that PC sends: nobody else on the network can put a QR on it.

If the Pi isn't listed (some routers block the PC's search), type its address instead: the panel shows it under the code.

**How fast:** every screen change, including a new amount, appears after one full refresh: about 4.5 seconds on the tested 2.13" HAT, about 2 seconds on black-and-white panels with `epd2in13_V4`, and up to 15 seconds on some three-colour panels.

## Over USB instead of Wi-Fi

A Pi Zero can be a USB serial device, so it needs no network: Counter Pay finds it like an ESP32 board. Use the Pi's **USB** data port (not PWR), then:

```bash
echo dtoverlay=dwc2 | sudo tee -a /boot/firmware/config.txt
echo -e "dwc2\ng_serial" | sudo tee -a /etc/modules
sudo reboot
```

In Counter Pay, add a **USB E-ink display** and leave the port on **Find it automatically**. The display keeps listening on Wi-Fi as well.

## Everyday

| | |
| --- | --- |
| Status and log | `systemctl status counterpay-display`, `journalctl -u counterpay-display -f` |
| Pair with another PC | `python3 ~/.local/share/counterpay-display/counterpay_display.py --reset && pkill -f counterpay_display.py` (it restarts by itself with a new code), or press **Remove** on the display in Counter Pay, which makes it forget the PC |
| Update | Run the install command again, as Counter Pay shows it for its current version. Or copy the new `counterpay_display.py` over `~/.local/share/counterpay-display/counterpay_display.py`, then `pkill -f counterpay_display.py`: it restarts by itself, no sudo needed. |
| Change panel or rotation | Run `install.sh` again with the new options |
| Uninstall | `sudo systemctl disable --now counterpay-display && sudo rm /etc/systemd/system/counterpay-display.service && rm -rf ~/.local/share/counterpay-display ~/.config/counterpay-display` |

**"GPIO busy"** in the log means another program has the panel. Stop it (for example an older dashboard script), then `sudo systemctl restart counterpay-display`.

## Try it without a Pi

```bash
python3 counterpay_display.py --panel mock
```

Frames arrive as `.pbm` images in `counterpay-frames/`, and the pairing code is printed. The protocol is described in [docs/DISPLAY-PROTOCOL.md](../../docs/DISPLAY-PROTOCOL.md).
