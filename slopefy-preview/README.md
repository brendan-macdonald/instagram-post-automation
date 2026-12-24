# Slopefy draft Reel preview

A preview-only worker for the first Slopefy test. It consumes a scout draft and a local file that is cleared for commercial editing. It emits a silent 1080×1920 MP4. No dependencies beyond Node and FFmpeg with drawtext, PNG and libx264 support.

```sh
FONT_BOLD=/path/to/bold.ttf FONT_REGULAR=/path/to/regular.ttf \
  node slopefy-preview/render.mjs draft.json licensed-clip.mp4 preview.mp4
```

Use the source page's authorized download, check the license and verify clearance before setting asset.status. Keep draft JSON and media together outside source control for production. The example uses licensed Pexels footage. FFmpeg reads only the video stream into the result. The circular S is a temporary brand mark. Replace it with the approved avatar before publication.

The draft carries the source, creator, license, overlay copy, separate Instagram caption, and trim. Repeated renders to the same output path replace the local preview after validation. The worker validates the decoded frame count and rejects an incomplete trim. It contains no publisher or credentials.

## Legacy Meta audit

The legacy uploader calls v19.0 for container creation, status and publishing. Meta retired Graph API v19.0 in May 2026. Choose a supported version and check the endpoint family and scopes for the account's OAuth path before writing the new publisher. Legacy schedules and containers have no role in this preview.

- [Legacy uploader](https://github.com/brendan-macdonald/instagram-post-automation/blob/main/utils/uploadToInstagram.js)
- [Meta API version lifecycle](https://developers.secure.facebook.com/docs/graph-api/changelog/versions/)
- [Meta Reel publishing reference](https://www.postman.com/meta/instagram/request/gabnx7r/publish-reel)

Live token validity, token expiry, account linkage and permissions are unknown. Once authorized credentials are available to a deployment, inspect token metadata privately and make a read-only account check. Capture expiry, granted scopes, account type and account ID. Credentials belong in a secret store. Keep the publish operation disabled until the approved draft, target account and schedule are confirmed.

## No terminal needed for production

Run Dot's scout on a schedule with a structured handoff to an authenticated intake. Store assets and previews in object storage. A managed container job takes queued renders and exits when empty. Keep approval and scheduled state in a durable database. A separate scheduled publishing job picks up due approved drafts, reconciles Meta container state after timeouts, and records final media IDs. This avoids leaving a personal terminal or upload tunnel running. Pick a host after the handoff and preview are working. This branch contains the preview worker only.
