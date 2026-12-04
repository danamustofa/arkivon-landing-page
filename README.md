# Arkivon landing page

Static landing page for Arkivon PDF Editor: plain HTML, CSS and JS, no build step.

- `index.html` (English) and `id/index.html` (Indonesian)
- `assets/` styles, script, fonts and images

On the server it lives in `/var/www/arkivon-landing` (owner `ubuntu`, group `www-data`). nginx serves `/`, `/id/` and `/assets/` from here; every other path (API, admin, updates) goes to the Laravel app in `arkivon-server`.

After editing on the server, give the files back to the web server group:

```sh
sudo chgrp -R www-data /var/www/arkivon-landing
sudo chmod -R u+rwX,g+rX,g-w,o-rwx /var/www/arkivon-landing
```
