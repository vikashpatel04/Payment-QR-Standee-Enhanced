# Guide

Everything beyond the [three-minute setup](../README.md).

- [Something doesn't work](#something-doesnt-work)
- [At the counter](#at-the-counter)
- [Displays](#displays)
- [Shortcuts](#shortcuts)
- [Updates](#updates)
- [Privacy](#privacy)

## Something doesn't work

**The phone doesn't open the page after scanning.** Check that the phone is on the same Wi-Fi as the PC, not on mobile data or a guest network. If Windows asked whether to allow Counter Pay on private networks and you said no, allow it under *Windows Security → Firewall → Allow an app*. If it still doesn't open, press **Not working?** beside the code: it shows the address and the code to type instead.

**The phone's screen turns off.** Tap the phone's screen once, so the page may keep it awake, and keep the phone on its charger. If it still turns off, set its screen timeout to the longest one.

**The browser's bars show on the phone.** Tap **Full screen** on the standby screen. On an iPhone: Share → **Add to Home Screen**, then open it from there.

**F9 does nothing.** Another program may use the key. Choose another one in **Settings → Shortcuts**.

**After Enter, I have to click my billing software again.** It probably runs as administrator: see [below](#if-your-billing-software-runs-as-administrator).

**"That isn't a UPI payment QR" when adding a photo.** Use a straight, sharp photo of the whole QR, or type your UPI ID instead. The ID is printed under most standee QRs.

**Something else.** **Settings → Open log folder** has `counter-pay.log`, which shows what happened. Describe the problem in an [issue](../../../issues) and attach it.

## At the counter

1. Ring up the bill as usual. The customer says "UPI".
2. Press **F9**. A slim pill rises from the bottom of the screen.
3. Type the amount and press **Enter**. You are back in your billing window.
4. The customer scans the QR. The amount is already filled in.
5. When the payment is announced, press **Shift+F9**. The display thanks the customer and goes back to your logo.

Counter Pay doesn't know whether a payment arrived. Trust your bank's SMS, merchant app or payment speaker, as you do now.

A QR always ends: when you clear it, when you show a new amount, after 3 minutes (you can change this), or if the display loses the PC for more than 10 seconds.

**Info Island** (optional, **Settings → Info Island**): a small black island at the top edge of your own screen with the amount and the time left. Green dot: the customer sees the QR. Red dot: no display is connected. Point at it for a × that hides it. Its size, corners and animation speed can be changed.

![The Info Island at the top of the billing screen, with a green dot, ₹1,140 and 2:43 left](media/info-island.png)

**Languages:** the customer's screen shows English and one more: Hindi, Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam, Punjabi or Odia (**Content → Display languages**).

**History** lists every QR you showed, with a CSV export for Excel.

## Displays

Add them in **Displays → Add display**. You can use several at once; they all show the same thing.

| Display | Notes |
| --- | --- |
| Phone or tablet | Scan the code with its camera. No app to install. |
| Another monitor | Full screen. It never opens on the cashier's own screen. |
| Raspberry Pi with an E-ink panel (beta) | You write the SD card, Counter Pay does the rest: type the Pi's name and password and press **Set up my Pi**. Wi-Fi or USB cable. [More](../clients/raspberry-pi/README.md) |
| ESP32 board with an E-ink panel (beta) | You connect eight wires, then press **Set up my board**. [More](HARDWARE.md) |
| Simulator | A window on this PC, for trying things out. |

## Shortcuts

**F9** shows an amount and **Shift+F9** clears it. Change them in **Settings** by pressing the keys you want. Try them on your billing screen first, so nothing collides. F12 can't be used: Windows keeps it for itself.

### If your billing software runs as administrator

Windows doesn't let a normal app hand the keyboard back to a program that runs as administrator. Run Counter Pay the same way, through Task Scheduler:

1. Task Scheduler → **Create Task**. Name it *Counter Pay*.
2. **General:** tick *Run with highest privileges*.
3. **Triggers:** *At log on* (your user).
4. **Actions:** *Start a program* → `%LOCALAPPDATA%\Programs\@counterpayagent\Counter Pay.exe`, arguments `--hidden`.
5. Turn off **Start at login** in Counter Pay's Settings, so it doesn't start twice.

## Updates

Counter Pay updates itself. It downloads in the background and installs only when the counter is quiet (10 pm to 8 am by default, with no QR showing) or when you quit it.

## Privacy

- Counter Pay never changes anything in your billing software.
- History holds the time, amount and reference of each QR you showed. No customer data, and it stays on your PC.
- It contacts the internet only to check for updates on GitHub.
- A phone display gets a read-only page, and only after it has the pairing code.

How each risk is handled: [SECURITY.md](SECURITY.md).
