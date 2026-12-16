# Counter Pay

**Show your customer a UPI QR with the exact amount already filled in.** Press F9, type the amount, press Enter. No more wrong or short payments.

![The cashier types 1140 in a small box over the billing software, and the customer's phone shows a QR for ₹1,140](docs/media/counter.png)

It works on top of any billing software. Money goes straight to your own UPI account. Free and open source, for Windows 10 and 11.

## Set it up in 3 minutes

All you need is your shop PC and any phone.

### 1. Install

**[Download Counter Pay](../../releases/latest)** (the file ending in `.exe`) and open it.

Windows may say "Windows protected your PC", because the app is new and not signed yet. Click **More info**, then **Run anyway**.

### 2. Say where the money goes

Add a photo of your shop's UPI QR, or type your UPI ID.

<img src="docs/media/setup-1-payee.png" alt="Setup asks for a photo of the shop's UPI QR, or its UPI ID" width="560">

### 3. Scan with a phone

That phone becomes the screen your customers see. It must be on the same Wi-Fi as the PC.

<img src="docs/media/setup-2-phone.png" alt="Setup shows a code to scan with the phone's camera" width="560">

Counter Pay then shows a ₹1 QR. Pay it once to see that the money reaches you. Done.

## At the counter

| Press | What happens |
| --- | --- |
| **F9**, the amount, **Enter** | The customer sees the QR for that amount |
| **Shift + F9** | The QR is cleared. Press it when the payment is announced |

Want to see it on your own screen too? Turn on the **Info Island** in Settings: the amount, the time left, and a green dot when your customer can see the QR.

![The Info Island, a small black tab at the top of the cashier's screen, shows ₹1,140 and 2:43 left](docs/media/info-island.png)

[![Watch the 75-second video](docs/media/counter-pay-poster.png)](https://github.com/user-attachments/assets/56edf1cb-2e22-44d4-9ac1-1a9ec37883ad)

▶ **[Watch the video](https://github.com/user-attachments/assets/56edf1cb-2e22-44d4-9ac1-1a9ec37883ad)** (75 seconds, with sound)

## Want a proper standee?

Start with a phone. Change later in **Displays → Add display**; Counter Pay sets up the hardware for you.

| Screen | What to buy |
| --- | --- |
| Phone or tablet | Nothing, use an old one |
| Second monitor | Any HDMI or USB-C monitor |
| [Small paper-like standee](clients/raspberry-pi/README.md) (beta) | Raspberry Pi Zero 2 W and a Waveshare e-Paper HAT. No wiring |
| [Same, with an ESP32 board](docs/HARDWARE.md) (beta) | ESP32 board and a Waveshare e-Paper panel. Eight wires |

## More

- [Guide](docs/GUIDE.md): every feature, and what to do when something doesn't work
- [Security and privacy](docs/SECURITY.md)
- [Code signing policy](docs/CODE_SIGNING.md): free code signing by SignPath Foundation, applied for
- [Build or change it yourself](docs/CONTRIBUTING.md)

[MIT License](LICENSE)
