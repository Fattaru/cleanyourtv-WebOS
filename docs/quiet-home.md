# Quiet Home on LG webOS

Quiet Home puts LG's Live TV tuner, installed apps and HDMI inputs in one grid. The initial layout starts with Live TV, followed by Netflix, Prime Video and an installed Jellyfin client when available, then other apps and HDMI inputs. Disney+ is hidden by default. Larger gaps separate the tiles, and app logos fit above their captions.

Use the direction buttons and **OK** to browse the grid. Hold **OK** for **Move** or **Remove from Home**. **Add tiles** restores hidden tiles and opens the **Sort tiles** menu. Moving the Magic Remote leaves the highlighted tile in place. The normal pointer controls are available inside menus.

## Optional Magic Remote cursor hiding

On an LG OLED55C17LB running firmware 03.53.45, the cursor disappeared about half a second after returning from Netflix or Live TV and almost immediately when moving the remote over the grid. Timing may vary on other TVs.

After installing both the launcher and helper from this branch, run `touch /media/developer/cleanyourtv/quiet-hide-pointer` in the TV shell to enable this feature. To disable it, run `rm -f /media/developer/cleanyourtv/quiet-hide-pointer`. Restart the TV after changing the setting.

When the grid opens or the cursor appears, Quiet Home asks the helper to send one **Up** key through LG's input service. The helper checks that Home is in the foreground. The launcher ignores the first **Up** event for up to 850 ms to keep the highlighted tile in place. If the simulated key never arrives, a physical **Up** press during that interval may be ignored.

## Device tested

The fork's Home takeover was used on an **LG OLED55C17LB** (2021 C1, firmware **03.53.45**). When waking from standby, **Quick Start+** helped avoid the initial LG Home screen. After a full restart, LG Home can appear while the boot scripts start. See the [upstream compatibility reports](https://lasharor.github.io/cleanyourtv-WebOS/tested-tvs/) for other models.

The launcher has also been checked in Chromium 68 and 79. Results on other TVs, including features such as HDMI-CEC and eARC, depend on the device and setup.

## Build from source

You need Git, Node.js (22 or later for the desktop preview), Python 3 and SSH access to a TV that already has root access and the Homebrew Channel. The TV and computer should be on the same local network.

```sh
git clone --branch c1-development https://github.com/Fattaru/cleanyourtv-WebOS.git
cd cleanyourtv-WebOS
node tools/build-pages.js
python3 ipk/build.py
```

The build creates the manager IPK with the fork's launcher in `dist/`. The Quiet Home theme is a separate file.

For a local preview using sample apps and inputs, run `node tools/preview.mjs quiet-home`. It opens the launcher in a desktop browser at `http://127.0.0.1:8765/home.html`.

## Install on a TV for the first time

Install on a TV with existing root access and Homebrew Channel. If CleanYourTV is already installed, back up your installation and settings before switching builds. The steps below are for a fresh installation. The setup installs a root service and boot hooks. Read the [upstream description of the system changes](https://lasharor.github.io/cleanyourtv-WebOS/tv-changes/) before running it.

Run the following from the clone on your computer. Replace the documentation address `192.0.2.10` with the TV's local IP address. This checks the build checksum, transfers the package and theme over SSH and installs the manager.

```sh
(
  set -eu
  tv=root@192.0.2.10
  ipk=com.cleanyourtv.manager_1.6.33_all.ipk
  (cd dist && shasum -a 256 -c "$ipk.sha256")

  archive=$(mktemp)
  trap 'rm -f "$archive"' EXIT
  COPYFILE_DISABLE=1 tar -cf "$archive" -C "$PWD/dist" "$ipk" \
    -C "$PWD" install.sh themes/quiet-home/theme.json

  ssh -T "$tv" '
    set -eu
    runtime=/media/developer/cleanyourtv
    service=/media/developer/apps/usr/palm/services/com.cleanyourtv.manager.service
    if [ -e "$service" ] || [ -f "$runtime/helper.js" ]; then
      echo "CleanYourTV is already installed. No changes were made." >&2
      exit 1
    fi
    stage=$(mktemp -d /tmp/cytv-quiet.XXXXXX)
    trap "rm -rf \"$stage\"" EXIT
    tar -xf - -C "$stage"
    CYTV_IPK="$stage/com.cleanyourtv.manager_1.6.33_all.ipk" sh "$stage/install.sh"
    theme="$runtime/themes/quiet-home-c1"
    mkdir -p "$theme"
    cp "$stage/themes/quiet-home/theme.json" "$theme/theme.json"
  ' < "$archive"
)
```

1. On the TV, open **CleanYourTV**. If the manager offers an upstream update, leave it pending to keep the fork's build.
2. For the first setup, turn off **Debloat LG’s ads and telemetry** and **Take over the Input key**. Select **Set up now**. If only **Set up anyway** is offered, review the TV and firmware information before proceeding.
3. Press **Home**, then open **Customise → Theme → Quiet Home**. In German, the path is **Anpassen → Design → Quiet Home**.
4. Test Home, Live TV, your HDMI inputs and audio before enabling optional features. To assign a shortcut, open **CleanYourTV → Updates & Home → Key remapping**, enable the feature, select **Add a button**, press the physical button and choose **Open an app**. Choose an installed app. Key detection depends on the remote and firmware.

## Return to LG Home

In the CleanYourTV manager, turn off **CleanYourTV as Home**. If Home is inaccessible, use the [SSH recovery steps](https://lasharor.github.io/cleanyourtv-WebOS/managing/#switching-between-lgs-home-and-the-launcher).

This branch is distributed as source. Use the build procedure above to obtain the fork's package.
