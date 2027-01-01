# Editing the SIGS website

Use a local checkout on `main`. Fetch before editing and preserve other people's work. Every file committed to this repository is public, including files that do not appear on the site. Keep attendee information, permissions evidence, administrative records and credentials in controlled storage. Board records and member portraits belong in private organization storage. Do not add rosters, individual board profiles or board portraits to this public repository.

## A normal update

1. Choose the record and check the facts with the content owner.
2. Edit the relevant JSON in `src/data/`. Use [the field templates](content-templates.md).
3. Run `npm run check` and `npm test`.
4. Run `npm run build`, `npm run links` and `npm run output:check`.
5. Start `npm run preview`. Read the changed page on a phone-width screen and with a keyboard. Test its links and any changed search terms.
6. Obtain the relevant content, translation or media review. Inspect the complete diff and stage only the intended files.
7. Commit the coherent change and push normally to `main` after the repository checks pass. A website release is a separate action described in [the release guide](release.md).

Use the established author and committer identity. Keep a commit subject to one line under 50 characters, beginning with a capital and ending without a period. Do not amend, rebase or force-push shared history. If direct access is blocked, keep the work local and contact an organization owner.

## Add or change an event

Add one `EventRecord` in `src/data/events.json` only when its public facts are ready. Reuse its ID and slug for later corrections, cancellation and recap. Check the date, local time, timezone, venue, admission, audience and registration policy before publishing. Put readable admission and audience information in the event's public details; do not infer it from an old poster.

Publication, lifecycle and registration are separate fields. Use `publication: "published"` for a public record. An event may be scheduled while registration is closed. A missing RSVP service is not an open registration form. Use the organization mailbox as the participation route until a real service is configured.

Set `rulesUrl` when the activity has a public rules document. Give the event an approved `heroImage` so its poster appears in the homepage feature and the event URL's sharing metadata. Share the English or Persian event URL; registration and rules links belong on that page.

For a timed occurrence, record start and end with explicit UTC offsets and `timeZone: "America/Los_Angeles"`. Pacific Time changes with daylight saving. Confirm the instants rather than appending PST to every date. For an actual all-day event use `allDay.start` and an exclusive `allDay.end`; do not call a historical date-only record all-day.

Enable `generateCalendarDownload` only for a precise schedule. Set `calendarUpdated` to the real update instant and increment `calendarSequence` when the schedule changes. Calendar downloads are snapshots. They do not promise automatic updates in a subscriber's calendar.

To cancel, keep the URL, set `eventState` to `cancelled`, close registration and explain the change in the public summary. A rescheduled record retains its ID, receives the confirmed instants and uses `rescheduled`. Do not call an elapsed announcement completed without occurrence support.

Historical corrections retain date precision and the archive label. If a room is uncertain, use the supported building or leave it unknown. Keep historical registration links closed. Tests protect the initial archive facts; update those assertions only after an intentional correction or archive addition has been reviewed.

## Publish photographs and collections

Select an image with publication permission and supported context. It may belong to a known event or an undated collection. Folder names and filenames do not establish event dates. Retain permission evidence and the original in controlled storage. Create web derivatives and smaller thumbnails, strip location metadata, preserve required visible credits and record dimensions. Avoid cropping faces without checking the result.

Add a `MediaRecord` in `src/data/media.json`. Its local `src`, dimensions, focal point, English and Persian alternative text, caption and credit describe the actual derivative. Use `thumbnail` for a smaller preview and `kind: "poster"` for artwork that should appear in full. Record the photographer's credit when known; otherwise use `Photographer not recorded.` rather than inventing a name or courtesy claim. Keep historical poster times and registration instructions in their original context.

Mark the record published and approved only after the publication decision. Reference its ID in the event gallery or hero field only when that association is supported; otherwise leave `eventId` null. For a collection, add a record in `src/data/mediaCollections.json` with a stable ID, English and Persian title and description, an optional note in both languages, a `coverId`, ordered `mediaIds` and any supported `eventIds`. An undated collection can have an empty event list. Grouping images does not establish a new event or its date.

Preview the collection and its images at narrow and wide widths. Test the viewer with Escape and verify focus returns to the opening link. Check captions, visible credits and image proportions. A media record does not itself establish permission.

## Publish a video

Review the approved clip and its audio. Create an MP4 web derivative and a WebP poster frame, then add a media record with `kind: "video"`, the local `src`, `videoPoster`, actual width and height, and duration in seconds. Include English and Persian alt text, a short caption naming the supported occasion or context, and descriptive text in `transcript`. Put visual detail in alt text and `transcript`; do not guess event names or dates. Use a known videographer credit, or `Videographer not recorded.` when it is unknown. Add the video ID to its collection's `mediaIds`.

Retain the original sound when publishing a recording. Set `audioContent` to match the public file. Use `silent` when no audio track exists; say in both descriptions when the original recording has no sound. Removing audio needs a specific editorial reason and an explicit explanation in both languages. Retain the original recording in controlled storage. If publishing audible speech, provide accurate English and Persian timed WebVTT files through `captions`, and check them against the audio. Both caption tracks are available from the native player in either language version. Describe relevant sounds and visual action without inventing dialogue.

Play every public video from beginning to end. Check duration, poster loading, keyboard controls, mobile playback, the audio label and both language descriptions. Confirm the actual public file has the intended audio before release.

## Resources and partners

Resource records use official destinations, a factual description, the date checked and an owner role. Recheck a link before changing its review date. Link to current university guidance for health, immigration, housing or financial questions.

Current partner recognition needs a confirmed relationship, permitted identity assets and accurate context. Dated acknowledgments stay historical. Do not add a payment link, sponsorship price or tax claim without an approved arrangement.

## Maintain Community Benefits

`src/data/benefits.json` holds the offers shared with the SIGS community. Each record has one stable `id`, English and Persian text and one or more options. Keep separate ticket types and code deadlines in separate options. A code for one city must not acquire another city's expiry date. Preserve code capitalization. A code containing a number does not establish a discount percentage.

For a Telegram announcement, retain its public post URL and actual announcement time in `publishedAt`. Use `sourceKind: "sigs"` for terms supplied directly by SIGS or `provider` for a provider's public offer. Add the corresponding public provider URL when available. Do not invent a Telegram link or publication time for an offer that has not been posted. Record the actual date the details were checked in `checkedOn`.

Include a `poster` only when approved artwork is available. Without it, the directory and detail pages use text layouts and omit poster controls. Keep historical poster wording in context when a venue or ticket tier changes. Poster files belong under `public/media/benefits/`; these offers do not create SIGS-hosted events, gallery albums or supporter relationships.

Use `availability: "dated"` only with supported dates or days, and `ongoing` for a confirmed current offer without an announced date limit. Use `confirm` when the offer or ticket inventory needs checking, and `ended` when the provider has explicitly withdrawn it or ended the relevant run. `validFrom` and `validThrough` describe the announced code window. A performance date does not establish that window. Use `eventDate` for one local event day, add `eventThrough` for a performance run, or use an ordered `eventDates` list for separate performances. Do not combine a list with a single date or range. Add `eventEnd` with an explicit UTC offset only when the exact end is known. The site includes the complete final Pacific day for a date-only expiry and handles an exact cross-midnight end separately.

State eligibility, identification, fees, refunds, booking steps and any referral arrangement in both languages. For prices, keep per-person and whole-booking totals distinct with `price.unit`; use `maximum` for a stated price range and `minimumTotal` for a minimum booking charge. An optional bilingual `bookingLabel` can describe a specific action, such as contacting SIGS. Publish only the contacts expressly advertised for redemption; approved telephone links use international `tel:` format. Keep financial account details and private correspondence out of records and images. Use the organizer's page to confirm ticket inventory; a published code is not proof that seats remain. Past offers stay reachable with their original terms and a past-offer notice.

The directory and every detail page are static HTML in both languages. They enter the sitemap and site search through the existing page registry. Filters and code-copy controls are optional browser enhancements; the terms, selectable codes, posters and ordinary links work without them. Benefit interface labels are in `src/i18n/benefits.ts`, merged into the shared dictionary. Keep both record languages in step, then run the normal checks and inspect the directory, a multi-option detail and an expired offer on phone and desktop screens before release.

## Maintain Support SIGS

The Support page uses `src/data/support.json` for its campaign, copy, audience estimates, media choices and optional sponsorship table. Its Persian copy belongs in `src/i18n/fa.json`. Keep the estimates dated and separate: a person may use several channels. Review the campaign at the end of spring 2027 and replace or retire the proposals before reusing them for another year. Funding here is for independent SIGS programs; photographs of an earlier collaboration do not establish a future funding arrangement or an attendee endorsement.

Only add sponsorship amounts and recognition terms after the organization approves the full proposal. Keep the four increasing options in `business.tiers`; each row has `amount`, `minimum`, `funding` and `recognition`, with its own complete benefits. Only the last option may use `minimum: true`. Add the common terms in `business.sharedRecognition` and the matching Persian dictionary entries. For giving instructions that involve another organization, confirm the arrangement and wording with that organization before adding the paragraph or informational link. Until then the page uses the mailbox to discuss a program. A download is optional: publish an approved, accessible English PDF under `public/documents/support/`, add its label and URL to the matching section, and review every page of the actual file. The page omits absent files and calculates the displayed file size from the PDF. Keep the HTML explanation useful without a download.

`organization.currentSponsors` in `src/data/organization.json` is the single current-supporter list, shared by Support and the homepage. Add only a consented public name, an optional verified HTTPS URL, an optional approved local logo, and optional `displayFrom` / `displayUntil` dates in `YYYY-MM-DD` form. Both end days are included using the campus time zone at build time. Rebuild the website when recognition starts, expires or is renewed. Remove the record when recognition ends. Names remain visible when a logo is absent or unavailable; retain the logo's natural proportions and colors. Do not infer a current relationship from an old event acknowledgment. Keep agreements, permissions, donor amounts and approval evidence in controlled private storage outside public Git history.

After a change, run the normal checks, review Support and the homepage in both languages at phone and desktop widths, test the section links and email subjects, and inspect the actual PDFs. The public page, navigation and footer work without JavaScript. A release follows the existing separate process.

## English and Persian updates

Both languages are published. Keep the interface dictionary in `src/i18n/fa.json` in step with new English labels, page descriptions and public-content wording. Prepare translations for review outside the public repository. An English interface string passed to `tr()` without a dictionary entry fails the Persian build with `Missing Persian interface text`. Add the exact English key and its reviewed Persian value. A proper name that retains its Latin spelling needs an explicit identity entry, such as `"Docunight": "Docunight"`. Run tests and the full build: source-message scans alone cannot find every computed label.

Event dates, venue and registration remain in the shared English event record. Add reviewed event text to `src/data/eventTranslations.json`, identifying its event, source revision and actual review date. Run `npx tsx scripts/translation-revision.ts EVENT_ID` to get the current English text revision. Record that value only after the reviewer has checked that version. A changed title or summary removes the Persian counterpart until it is reviewed again. Preserve Latin names and contact URLs until an approved Persian spelling exists.

Review new text in both languages, with reciprocal language links and correct `lang="fa" dir="rtl"` markup. Add Persian alternative text and captions when publishing media. Check real paragraphs, half-spaces, mixed Latin text, buttons, search results and Gregorian dates at 320 px. The output check verifies language counterparts and search indexes. Unreviewed copy must not be committed simply because it is excluded from search.

## A failed build or correction

Read the first validation error, correct the named record, and rerun the same checks. Avoid deleting unrelated content to make a build pass. Restore the last working file from Git if needed, then make a new corrective commit. For a live correction, validate and release the corrective commit through the same release gate.

At the annual handoff, assign a technical steward, content owner and Persian reviewer. Confirm at least two organization owners and the organization mailbox recovery route. Review service ownership, dependencies, resource links and organization contact routes. Store credentials in the relevant account's secure settings, with recovery access held by the organization.
