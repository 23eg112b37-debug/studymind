# Getting a link for your app (deployment guide)

Your app has two parts: the **website** (React) and the **backend** (Python + AI). To share a link, both must run
somewhere other people can reach. This project is now set up so that **one address serves both**
(`https://your-link/` = website, `https://your-link/api/...` = backend), which makes sharing simple.

Pick ONE path:

| Path | Link looks like | Cost | Link works when… | Data kept? | Best for |
|---|---|---|---|---|---|
| **A. Tunnel from your PC** | `https://random-words.trycloudflare.com` | Free | Your PC is on and the app is running | Yes (on your PC) | Showing friends / a demo **today** |
| **B. Render (cloud)** | `https://studymind.onrender.com` | Paid (a persistent disk needs a paid plan) | Always | Yes (on the disk) | A real, permanent link |
| **C. Your own server (VPS)** | `https://your-domain.com` | Small monthly fee | Always | Yes | Full control, custom domain |

> **Why not a free cloud host?** Render's free plan erases its disk whenever the app sleeps or restarts and sleeps after
> 15 minutes of no visitors, so every account and uploaded document would vanish. Its free plan also has only 512 MB RAM.
> Hugging Face now requires a paid plan for Docker Spaces. So for a permanent link, plan on a small paid server.

---

## Before you start (all paths)

1. **Keep your Groq key secret.** It lives only in `backend\.env` (or the host's "environment variables").
   Never upload `.env` to GitHub. (The included `.gitignore` already blocks it.)
2. **Everyone shares your Groq limits.** Each user's questions, notes and summaries use *your* key and the free tier's
   per-minute limit. With many users at once people will see "rate limit" waits. If you expect lots of users, upgrade
   your Groq plan (console.groq.com).
3. Test locally first: sign up, upload a file, generate questions. Then deploy.

---

## Path A: free link from your own PC (about 5 minutes)

**Step 1: Install the tunnel tool (once).** Open CMD:
```cmd
winget install --id Cloudflare.cloudflared
```
(If `winget` isn't available, download `cloudflared-windows-amd64.exe` from
https://github.com/cloudflare/cloudflared/releases , rename it `cloudflared.exe`, and put it in the project folder.)
Close and re-open CMD afterwards.

**Step 2: Start the app on one address.** Double-click **`share_locally.bat`** in the project folder
(or run it from CMD). It builds the website and starts everything on `http://localhost:8000`.
Check that http://localhost:8000 opens your app and you can sign in. **Keep this window open.**

**Step 3: Create the public link.** Open a **second** CMD window:
```cmd
cloudflared tunnel --url http://localhost:8000
```
After a few seconds it prints a line like `https://something-random.trycloudflare.com`. **That is your link.**
Send it to anyone. 🎉

Good to know:
* The link stops working when you close either window or turn off the PC, and a **new random link** is created each time.
* Anyone with the link can create an account on your app.
* Very long requests can be cut off by the tunnel after ~100 seconds. The app already works in short steps
  (summaries, notes, questions), but a huge **scanned PDF upload** may time out - upload smaller files.

---

## Path B: permanent link on Render (recommended for a real launch)

### B1. Put the project on GitHub
1. Create a free account at https://github.com and click **New repository** (name it `studymind`, keep it **Private**).
2. In CMD, inside the project folder (the one that contains `Dockerfile`):
```cmd
git init
git add .
git commit -m "StudyMind"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/studymind.git
git push -u origin main
```
(Install Git first from https://git-scm.com if the command is not found.)
Check on GitHub that **no `.env` file** was uploaded.

### B2. Create the service on Render
1. Sign up at https://render.com and connect your GitHub account.
2. Click **New → Blueprint**, choose your `studymind` repo. Render reads `render.yaml` and fills everything in.
   *(Or do it by hand: **New → Web Service** → pick the repo → **Language/Runtime: Docker** → choose a **paid** plan with
   at least **2 GB RAM** → **Advanced → Add Disk**: Mount path `/data`, size 5 GB → Health Check Path `/health`.)*
3. When asked for environment variables, set:

| Name | Value |
|---|---|
| `GROQ_API_KEY` | your key from console.groq.com |
| `GROQ_VISION_MODEL` | `qwen/qwen3.8-27b` |
| `AUTH_SECRET` | any long random text (the Blueprint generates it for you) |
| `DATA_DIR` | `/data` |
| `EMBEDDINGS` | `onnx` |
| `SERVE_FRONTEND` | `1` |
| `ANONYMIZED_TELEMETRY` | `False` |

4. Click **Create / Deploy**. The first build takes several minutes (watch the **Logs** tab).
5. When it says **Live**, open the URL at the top of the page: `https://studymind-xxxx.onrender.com`. **That is your link.**
   Create your account and test an upload.

### B3. Updating later
Change the code, then in CMD: `git add .` → `git commit -m "update"` → `git push`. Render rebuilds automatically.

### B4. Custom domain (optional)
Render → your service → **Settings → Custom Domains** → add `www.yourname.com` and follow the DNS instructions.
HTTPS is added automatically.

> **RAM note:** The 512 MB plans are too small for PDF reading + search together and may crash. Use **2 GB or more**.
> Do not change the number of workers; the app must run as **one** process.

---

## Path C: your own server (VPS) with Docker

Any provider works (DigitalOcean, Hetzner, AWS Lightsail, Contabo…). Choose Ubuntu with **at least 2 GB RAM**.

```bash
# on the server (SSH in first)
curl -fsSL https://get.docker.com | sh
git clone https://github.com/YOUR-USERNAME/studymind.git && cd studymind
docker build -t studymind .
docker run -d --name studymind --restart unless-stopped -p 80:8000 \
  -v studymind-data:/data \
  -e GROQ_API_KEY=your_key_here \
  -e GROQ_VISION_MODEL=qwen/qwen3.8-27b \
  -e AUTH_SECRET=$(openssl rand -hex 32) \
  studymind
```
Your link is `http://SERVER-IP`. For **HTTPS** with a domain (needed so browsers trust password forms), point your
domain's A-record at the server and put Caddy in front:
```bash
sudo apt install -y caddy
echo 'your-domain.com { reverse_proxy localhost:8000 }' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```
(Then run the container with `-p 127.0.0.1:8000:8000` instead of `-p 80:8000`.)
Update later: `git pull && docker build -t studymind . && docker rm -f studymind` and run the `docker run` line again - your data
stays in the `studymind-data` volume.

---

## After you deploy: checklist
- [ ] Open the link on your phone as well - sign up, upload, generate questions, make notes, chat.
- [ ] Back up the data: it is the `/data` folder (accounts = `users.db`, files = `users/`, search index = `chroma/`).
- [ ] Keep an eye on your Groq usage; rotate the key at console.groq.com/keys if it was ever shared.
- [ ] Only share the link with people you trust until you are comfortable with your Groq limits.

## Troubleshooting
| Problem | Fix |
|---|---|
| Blank page or "Not Found" on refresh | Make sure `SERVE_FRONTEND=1` is set. |
| "Please sign in" keeps appearing | Set a fixed `AUTH_SECRET`; if it changes, everyone is logged out. |
| Accounts/documents disappear after restart | The disk is not attached - check the disk mount path is `/data` and `DATA_DIR=/data`. |
| Build fails at the pip step | Open the build log and send me the last 20 lines. |
| "no working vision model" | Set `GROQ_VISION_MODEL` to a model listed at console.groq.com/docs/vision. |
| App crashes / restarts under load | Not enough RAM - use a 2 GB+ plan. |
| Rate limit messages | Normal on Groq's free tier with several users - wait a minute or upgrade the Groq plan. |
