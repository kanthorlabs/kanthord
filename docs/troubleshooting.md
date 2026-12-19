# Troubleshooting

What a person who runs KanthorD can meet, and what to do about it. Each entry names what you see, why it happens and how to fix it.

## An image build fails with `layer not known`

**What you see.** A command of KanthorD that builds an image ends with an error that holds this text:

```
checking if cached image exists from a previous build: getting top layer info: layer not known
```

A command of `evals/src/` shows it as the reason of `error.scenario.image.failed`. It comes and goes: the same command passes when you run it again, and it fails more often when several commands build and remove images at the same time.

**Why.** It is a fault of Podman, and not of your image. A build looks at each image of the store for a layer that it can use again. Podman 5.8.1 and older fail the build when another Podman process removes one of these images in between. Podman 5.8.2 and newer, so each Podman 6, pass over such an image.

**How to check.** Run `podman version`. On macOS and on Windows the build runs in the Podman machine, so read the version under `Server`, and not the one under `Client`.

**How to fix.** Upgrade to Podman 6. The recommended version is Podman 6.2.1: the checks of this repository run it, and `.github/actions/podman/release.json` names it.

- **macOS, with Homebrew.** Upgrade the client, then the Podman machine:

  ```
  brew upgrade podman
  podman machine os apply quay.io/podman/machine-os:6.2 --restart
  podman version
  ```

  The second command keeps the images, the containers and the volumes of the machine. A machine that Podman 5.5 made needs it: on such a machine `podman machine os upgrade` of Podman 6 ends with `unknown flag: --host-version`.

- **Linux.** Install Podman 6 with the packages of your distribution: they bring the netavark, the aardvark-dns and the configuration that Podman 6 needs. When it has none, `.github/actions/podman/action.yml` shows what the checks do on Ubuntu 26.04, whose packages hold Podman 5.7.0. It builds Podman from its source. It takes netavark 2 and aardvark-dns 2 from their releases, because Podman 6 does not work with netavark 1. It writes a `storage.conf` for the user, because Podman 6 reads the `graphroot` of the `storage.conf` of the system for each user. It names the `nftables` firewall driver, because netavark 2 has no `iptables` driver.

KanthorD does not run a failed build again. A retry hid this fault until many builds ran at once, so the fix is the upgrade.
