# Setup guide — written for a complete beginner

You need access to a computer for the initial setup. Once completed, the tracker works on your iPhone.

## Part 1 — Create a free GitHub account

1. Open GitHub in a browser.
2. Select **Sign up**.
3. Create your account and verify your email address.
4. Return to GitHub and sign in.

## Part 2 — Create the repository

1. On GitHub, select the **+** button in the top-right corner.
2. Select **New repository**.
3. Enter the repository name exactly as:

   `pokemon-151-portfolio`

4. Choose **Public**. This is required for the simplest free GitHub Pages setup.
5. Do **not** select “Add a README file”, `.gitignore`, or licence.
6. Select **Create repository**.

Keep this page open.

## Part 3 — Upload the supplied project

1. Download and unzip `pokemon-151-portfolio.zip`.
2. Open the unzipped folder. You should see files including `index.html`, `README.md`, `data`, `scripts`, and `.github`.
3. On the empty GitHub repository page, select **uploading an existing file**.
4. Drag the **contents inside** the unzipped folder into the upload box. Do not upload the outer folder itself.
5. Check that GitHub shows files from the `data`, `scripts`, `assets`, and `.github/workflows` folders.
6. In the commit message box, enter `Initial Pokémon portfolio`.
7. Select **Commit changes**.

If your computer hides the `.github` folder, dragging the whole contents normally still includes it. After upload, confirm that the repository displays a `.github` folder.

## Part 4 — Enable GitHub Pages

1. Open the repository's **Settings** tab.
2. In the left-hand menu, select **Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Return to the repository's main page.
5. Open the **Actions** tab.
6. You should see a workflow called **Deploy website** running.
7. Wait for its status to turn green. This normally takes one or two minutes.
8. Return to **Settings → Pages**. Your website address will now be shown.

It will normally look like:

`https://YOUR-USERNAME.github.io/pokemon-151-portfolio/`

## Part 5 — Run the first price update

1. Open the repository's **Actions** tab.
2. In the left-hand list, select **Update card prices**.
3. Select **Run workflow**.
4. Leave the branch as `main`.
5. Select the green **Run workflow** button.
6. Wait for the workflow to finish.

The first run is slower because it scans the TCGCSV catalogue to resolve TCGplayer IDs. Later daily runs are much faster.

After the updater finishes, it commits the new data automatically. That commit starts the website deployment again. Wait another minute, then refresh your website.

## Part 6 — Check card matches

The automatic matcher may not uniquely identify every card.

1. In the repository, open `data/match-review.json`.
2. If it contains only `[]`, there are no duplicate matches to review.
3. Cards that could not be found or need review will also show this status on the website.
4. Send the `match-review.json` file back to ChatGPT and ask for exact override entries.
5. Those corrections go into `data/match-overrides.json`.
6. Run **Update card prices** again after adding corrections.

## Part 7 — Add it to your iPhone Home Screen

1. Open the live website in Safari on your iPhone.
2. Tap the **Share** button.
3. Scroll down and select **Add to Home Screen**.
4. Choose **Add**.

The tracker will now open like an app.

## What happens automatically

The updater runs daily at 21:25 UTC. During British Summer Time this is approximately 22:25 in London. It:

1. Downloads the latest market prices.
2. Converts them to GBP.
3. Adds the day's values to price history.
4. Recalculates seven-day averages.
5. Commits the updated files.
6. Redeploys the website.

Scheduled GitHub workflows can be delayed during busy periods, so the time is approximate.

## Ownership data

The **Owned** buttons are stored only in the browser on that device. This means:

- They are private.
- They are not stored publicly in GitHub.
- Marking a card owned on your iPhone will not automatically mark it owned on another device.
- Clearing Safari website data may remove those selections.

## Troubleshooting

### The website says 404

Open **Settings → Pages** and confirm the source is **GitHub Actions**. Then check the **Actions** tab for a failed `Deploy website` run.

### The price workflow cannot push changes

Open **Settings → Actions → General**. Under **Workflow permissions**, choose **Read and write permissions**, then save. Run the updater again.

### Some cards show “TCGplayer match pending”

Open `data/match-review.json`. Ambiguous or missing cards need a one-time manual override.

### The scheduled updater stops after a long period

GitHub can disable scheduled workflows in inactive public repositories after 60 days without repository activity. The updater normally creates regular commits, but if it stops, open **Actions → Update card prices** and enable or run it again.
