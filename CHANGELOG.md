# Raneto Changelog

## UNRELEASED / v0.18.2

- **[Edit]** Search page styles are part of raneto.css, one stylesheet fewer to load
- **[Edit]** Buttons use jQuery .on("click") in place of the deprecated .click()
- **[Add]** Dark mode follows the system setting
- **[Add]** Code blocks follow the system's light or dark setting (highlight.js a11y-light and a11y-dark)
- **[Edit]** The login page starts in the username field with no script needed and leaves empty fields to the browser
- **[Fix]** Right-to-left pages (config.rtl_layout) are set in the HTML, with no script needed
- **[Fix]** The menu hides an empty "Main articles" category, except from editors, who use its Add page button
- **[Add]** Browser tests run in Firefox and WebKit too
- **[Add]** Browser tests for the WCAG 2.2 criteria axe can't check
- **[Fix]** Pages pass the WCAG 2.2 AA checks: darker teal buttons and text, underlined links in page text, and a label for the editor
- **[BREAKING]** Minimum Node.js is v26.15.1 LTS
- **[BREAKING]** Replacing config "analytics" with "google_analytics_id"
- **[Fix]** Home page no longer fails when config.home_meta is omitted
- **[Add]** initialize() options for embedding and tests: logger, env, requestLogging
- **[Add]** End-to-end tests of the assembled app
- **[Add]** config.insecure_allow_http (env INSECURE_ALLOW_HTTP) for local development over plain HTTP: drops upgrade-insecure-requests and Strict-Transport-Security
- **[Fix]** Dates in page headers, such as `Modified: 2016-09-14`, no longer show a day early west of UTC
- **[Security]** Search results show page text that looks like HTML, such as `&lt;a href=…&gt;`, as text instead of turning it into tags
- **[Fix]** Google Analytics (`config.google_analytics_id`) loads without CSP nonces, on the login page too
- **[Fix]** The CSP allows the hosts Google Analytics 4 sends to, regional ones included (`*.google-analytics.com`, `*.analytics.google.com`, `*.googletagmanager.com`)
- **[Fix]** Each menu category opens and closes on its own, and the menu and the Google sign-in link have labels
- **[Fix]** The editor's styles load under the CSP. CSP nonces are on unless config.csp_nonce is false
- **[Fix]** Ensuring every language file has every translation key (in English until translated)
- **[Edit]** Sync repo settings for eslint, prettier, editorconfig
- **[Add]** Browser tests for Add Page, Delete Page, and Add Category (#188, #218, #385)
- **[Fix]** Rate limit counts pages, not the theme files they load
- **[Fix]** Saving after being logged out says so and keeps the edits, to save after logging in again in a new tab
- **[Edit]** Lint with the promise and jest recommended rules
- **[Deps]** Upgrading eslint from v9.39.5 to v10.17.0, upgrading plugins, drop prettier plugin
- **[Deps]** Upgrading marked from v17.0.6 to v18.4.5
- **[Fix]** No deprecation warning from express-rate-limit at startup
- **[Add]** Browser tests for reading: images, code highlighting, table of contents and search
- **[Fix]** Pages no longer slow down with each view and then fail (stack overflow) on a long-running server
- **[Deps]** Upgrading sitemap from v9.0.1 to v10.0.0
- **[Fix]** The sitemap no longer fails when one page has a Modified date that can't be read
- **[Deps]** Upgrading helmet from v8.3.1 to v9.0.0
- **[Deps]** Upgrading js-yaml from v4.3.3 to v5.6.1
- **[Deps]** Upgrading glob from v13.0.7 to v15.0.17
- **[Fix]** Saving a page with no header fields no longer adds an empty header
- **[Add]** Browser tests for the editor: escaping, long pages (#393), header fields and heading titles
- **[Fix]** The editor's save messages follow the site language
- **[Add]** Browser tests with Playwright (npm run e2e), starting with login
- **[Fix]** Login returns to the page that asked for it, and success no longer shows a warning
- **[Fix]** The editor preview shows images, links and percent-vars as the saved page does, with the same line breaks (#289, #376)
- **[Fix]** A title taken from the first heading is shown once, and a header Title is no longer replaced by it (#208)
- **[Fix]** E2E tests no longer fail at random when another program holds the same port on 127.0.0.1
- **[Fix]** Pages with dots in their names open, and non-page files return 404 instead of hanging (#140, #209, #317)
- **[Fix]** Saving in the editor keeps every page header field, not only Title, Description and Sort (#326, #411)
- **[Fix]** Search works when config.searchExtraLanguages is not set (#307)
- **[Add]** Login tests, and an initialize() sessionStore option so tests keep sessions in memory
- **[Security]** Warn when authentication_for_read is set without authentication
- **[Fix]** Error pages show the menu, except to readers who must log in first (#137)
- **[Fix]** Folder index.md pages open at their menu link, and Delete never hides a folder
- **[Fix]** Edit on the home page opens index.md, and Edit links stay on this site (#288)
- **[Fix]** Add Page works in subfolders and in folders titled by a meta file (#188, #385)
- **[Fix]** The menu and home page list pages at any folder depth, not only three levels (#53, #365)
- **[Fix]** Add Page and Delete work when editing is on without authentication (#218)
- **[Edit]** End-to-end tests use the theme set in config/config.js, so a theme linked there for local development is tested too
- **[Fix]** Pages and categories without a sort value are listed alphabetically again
  - contributed by **@Mikeyp170** in #419 fixes #389
- **[Edit]** Sort pages one folder level at a time without the .md extension, so shorter names come first
- **[Fix]** Support editing pages in nested subcategories
  - contributed by **@dkuhlman** in #407 fixes #406
- **[Add]** config.trust_proxy for reverse proxy deployments
  - contributed by **@ppastur** in #414 fixes #413
- **[Edit]** Request body limit raised from 100kb to 5000kb
  - contributed by **@bitparanoid27** in #415
- **[Add]** Allow `<details>` and `<summary>` HTML tags in pages
  - contributed by **@ppastur** in #416 fixes #412
- **[Add]** Page title from the first Markdown heading when no title is set
  - contributed by **@chris2fr** in #410 fixes #208
- **[Edit]** Template customization tutorial covers installing a theme from npm
  - contributed by **@chris2fr** in #410
- **[Fix]** Page headers end at the first closing `---` or `*/`, so a later horizontal rule or comment no longer cuts the page short; headers with Windows line endings are read
- **[Fix]** Container image installs the locked dependency versions, without install scripts
- **[Fix]** GitHub Actions: Docker releases only from version tags or main, Codecov uploads without a stored token, the FOSSA key is kept out of jobs that run npm, and checkouts don't keep the token
- **[Fix]** Container no longer packages "content" directory
- **[Edit]** Improving default configuration and validation
- **[Add]** config.csp_nonce boolean
- **[Misc]** Linting / Prettier

## 2026.03.10 / v0.18.1

- **[BREAKING]** Minimum Node.js is v24.x LTS
- **[Fix]** Filepath location for language translations
- **[Fix]** Path traversal vulnerability
- **[Fix]** Sitemap string escaping
- **[Fix]** Better escaping and sanitization for markdown rendering
- **[Fix]** GitHub Actions repository permissions: read-only
- **[Fix]** Search ReDoS with lunr
- **[Fix]** Login password comparison
- **[Fix]** Path traversal outside of content directory
- **[Fix]** Authentication redirect continues with flow
- **[Fix]** Prevent error details leakage
- **[Fix]** Editor escaping Markdown content and base_url
- **[Fix]** Ensure redirect "return" is relative path only
- **[Fix]** Using callback for logout
- **[Fix]** Explicitly specify "Lax" for cookies
- **[Add]** Rate Limiting (200 req/min)
- **[Add]** Configuration verification function
- **[Add]** CSP Nonce with res.locals.csp_nonce
- **[Edit]** Refactoring (simplify, use native functions)
- **[Deps]** Upgrading marked from v16.4.2 to v17.0.2

## 2025.09.15 / v0.18.0

This is a modernization refactor.

- **[BREAKING]** Default port is 8080 and not 3000
- **[BREAKING]** Minimum Node.js is v22.x LTS
- **[BREAKING]** Rename branch to "main" from "master"
- **[BREAKING]** Packages removed: `pm2`, `commander`, `tail`, `serve-favicon`
- **[BREAKING]** `bin/raneto` removed as it is out of scope. Please do not use PM2 and instead use `npm start`, containers, systemd, etc.
- **[BREAKING]** Modernizing, moving to ESModules, `require => import`, `const/let`, `node:` import prefix, `module.exports => export`, `'use strict';` etc.
- **[BREAKING]** CSP (Content Security Policy) is now enforcing
- **[New]** Theme redesign
- **[New]** Table of Contents Link Targets (marked-gfm-heading-id)
  - contributed by **@dkuhlman**
- **[New]** Multi-architecture container builds
- **[New]** File-based sessions to prevent requiring login on restart
- **[Fix]** Better searching (fuzzy, partial matches)
- **[Misc]** Replacing underscore with lodash and sanitize-html
- **[Misc]** Remove node-fetch, using native Node.js version
- **[Misc]** Remove extend, explicitly declaring @eslint/js dependency
- **[Misc]** Remove hogan-express in favor of mustache-express
- **[Misc]** Change "Meta information" to "metadata"
- **[Misc]** Upgrading to Express v5.x
- **[Misc]** Dependency upgrades
- **[Add]** Container build (raneto:latest) on push to main
- **[Add]** Container build (raneto:tag) on tag creation
- **[Fix]** Windows support (mainline versions only)

## 2024.02.22 / v0.17.8

- **[New]** ShowOnMenu by @mgdesign #388
- **[Misc]** Upgrading to latest Node.js LTS v18.x and v20.x
- **[Misc]** Linting / Prettier

## 2024.02.21 / v0.17.7

- **[Fix]** Markdown content parser/sanitization (https://github.com/ryanlelek/Raneto/commit/863aaf5095010e1013715e16e4fd474166c2591a)
- **[Misc]** Dependency upgrades (https://github.com/ryanlelek/Raneto/commit/ed4f09780539644ac82b7767f911a061c7395d40)

## 2023.11.05 / v0.17.6

- **[Misc]** Dependency upgrades

## 2023.06.20 / v0.17.5

- **[Misc]** Dependency upgrades

## 2023.04.11 / v0.17.3

- **[New]** Linter Updates
  -- https://github.com/ryanlelek/Raneto/commit/dddade7e5b8f49f8ec9171265d2201bfad11fa50 (ESLint 1)
  -- https://github.com/ryanlelek/Raneto/commit/563756816957f7389fe7d615604f2f486f9155e5 (ESLint 2)
  -- https://github.com/ryanlelek/Raneto/commit/878e95b3a0a7398d9e7baf708398745ffcca44a8 (Prettier)
- **[Fix]** Commander/PM2 (Unsupported)
  -- https://github.com/ryanlelek/Raneto/commit/19605c228353d2971bd6fbb126a24b696f085851
- **[Misc]** Dependency upgrades
  -- Packages current as of today (exception: `glob`)
  -- https://github.com/ryanlelek/Raneto/commit/66e08c615eec2fa141ea5512f94f21167e00036d (Container Image)
  -- https://github.com/ryanlelek/Raneto/commit/bf6d33ec9f2c9ac31c144155b00091d56e020f6a (NPM Packages)
- Extract `themes/` to new repository/package [@raneto/theme-default](https://github.com/raneto/theme-default)
- Extract `example/` to new [repository](https://github.com/raneto/example)
- **[Removed]** Package `gulp-shell`
- **[Removed]** Package `markdown-it`

## 2022.08.28 / v0.17.2

- **[Fix]** Crash for ignored directories by @pmoleri #369
- **[Docs]** Updated, first pass
- **[Misc]** Pipelines fixed after Travis CI shutdown
- **[Misc]** Dependency upgrades
  -- Packages current as of today (exception: bootstrap)

## 2022.08.02 / v0.17.1

This release includes **IMPORTANT - SECURITY FIXES**

- **[SECURITY]** Sanitization, DoS, Best Practices by @J-GainSec #368
  -- Mitigation @ryanlelek #370
- **[New]** Finnish Translation by @Mixerboy24 #363 Oksanen / LocalghostFI Ltd
- **[Fix]** Redirect Fix on server restart, suggested by @leofranke95 #340
- **[Fix]** Docker image build process by @jj-style #355
- **[Fix]** Top bar navigation by @norogoth #357 #358
- **[Fix]** Add Page to Current Category @Meiwer #364

## 2021.03.28 / v0.17.0

Possible breaking changes, based on your implementation

- **[Edit]** Listening on `127.0.0.1` instead of all interfaces #345

## 2021.02.04 / v0.16.6

- **[Fix]** Example configuration file #338
  - contributed by **@ryanlelek**

## 2020.12.25 / v0.16.5

- **[New]** Swedish translation
  - contributed by **@Synt3x**
- **[New]** Japanese translation
  - contributed by **@filunK**
- **[New]** Add table of contents
  - contributed by **@benruehl**
- **[New]** Added side menu collapsing functionality
  - contributed by **@philipstratford**
- **[New]** Visibility of menu on pages toggle
  - contributed by **@philipstratford**
- **[New]** Google groups restriction
  - contributed by **@Axadiw**
- **[New]** Category meta description
  - contributed by **@marcello.gorla**

- **[Doc]** TOC and site menu on pages
  - contributed by **@philipstratford**
- **[Doc]** Updated install, guide, and README pages
  - contributed by **@Arthur Flageul**

- **[Fix]** Fixed bug highlighting of second-level page titles
  - contributed by **@philipstratford**
- **[Fix]** #189 base_url config
  - contributed by **@ryanlelek**
- **[Fix]** Side menu visibility
  - contributed by **@Synt3x**
- **[Fix]** lunr-languages/tinyseg instead of tiny-segmenter
  - contributed by **@filunK**
- **[Fix]** Travis, Yarn, NPM, etc.
  - contributed by **@filunK**
- **[Fix]** wrong fitvids js location
  - contributed by **@jrichardsz**

## 2019.08.11 / v0.16.4

- **[New]** Async IO Improvements #294
  - contributed by **@pmoleri**
- **[New]** Danish Translation #292
  - contributed by **@MortenHC**
- **[Fixed]** Heroku postinstall script #291
  - contributed by **@shamork**
- **[Fixed]** Code fixes for upgraded dependencies
  - contributed by **@ryanlelek**
- **[Misc]** Dependency upgrades

## 2019.01.19 / v0.16.2

- **[New]** Polish Translation
  - contributed by **@suprovsky - Radosław Serba**
- **[Fixed]** base_url ignored on login page #200
  - contributed by **@GrahamDumpleton**
- **[Fixed]** Request for translations.json doesn't include base_url #279
  - contributed by **@GrahamDumpleton**
- **[Fixed]** Proxy subfolders #189
  - contributed by **@GrahamDumpleton**
- **[Misc]** Dependency upgrades

## 2018.04.21 / v0.16.0

- **[New]** Better Multi-Language Support!
  - contributed by **@Orhideous**
- **[New]** Raneto can be served from non-root path (URI Prefix)
  - contributed by **@gugu**
- **[Misc]** Upgrade to lunr v2.x
  - contributed by **@Orhideous**
- **[Misc]** Code Refactor
  - contributed by **@Orhideous**
- **[Misc]** Dependency upgrades

## 2018.03.29 / v0.15.0

- **[New]** Language Translations!
  - Romanian contributed by **@mariuspana**
- **[Fixed]** #192 Any metadata will now cause metadata to render
  - **@mralexgray**
- **[Fixed]** Login page loading of jQuery Backstretch plugin
  - **@Zezzty**
- **[Fixed]** #247 Search result page no longer shows excerpt as link text
  - **@Zezzty**
- **[Fixed]** #251 #194 Documentation in README for local install
  - **@shui**
- **[Misc]** Dependency upgrades

## 2018.01.09 / v0.14.0

- **[New]** Language Translations!
  - Spanish contributed by **@dgarcia202**
  - Norwegian contributed by **@kek91**
  - Hungarian contributed by **@gabord**
- **[New]** Multi-level Page Nesting
  - **@denisvmedia**
- **[New]** Marking Active Category in UI
  - **@pmoleri**
- **[New]** Export of Raneto class
  - **@pmoleri**
- **[Improvement]** Search with Special Characters
  - **@cassiobsilva**
- **[Improvement]** Upgrade to SweetAlert2
  - **@limonte**
- **[Misc]** Remove Babel
  - **@pmoleri**
- **[Misc]** Move from JSHint to ESLint
  - **@Sparticuz**
- **[Misc]** Code Refinements
  - **@furier**
  - **@dettoni**
  - **@denisvmedia**
  - **@dgarcia202**
- **[Misc]** Document Refinements
  - **@dgarcia202**
  - **@n7st**
- **[Misc]** Dependency upgrades

## 2017.03.15 / v0.13.0

- **[New]** Nested Pages
  - contributed by **@zmateusz**
- **[New]** Manual Category Title
  - contributed by **@theRealWardo**
- **[New]** Last Edited Metadata Header
  - contributed by **@Sparticuz**
- **[New]** Require Authentication for Viewing
  - contributed by **@bschne** and **@mohammadrafigh**
- **[Improvement]** Meta Data RegEx Refinement
  - contributed by **@cmeyer90**
- **[Improvement]** Unix Sitemap Generation
  - contributed by **@forsureitsme**
- **[Improvement]** Display All Files Fix
  - contributed by **@forsureitsme**
- **[Misc]** Code Refinements
  - **@shyim**
  - **@Sparticuz**
  - **@theRealWardo**
- **[Misc]** Dependency upgrades

## 2016.09.13 / v0.11.0

- **[New]** Language Translations!
  - Mandarin Chinese contributed by **@noahvans**
  - French contributed by **@sfoubert**
  - Brazilian Portuguese contributed by **@ToasterBR**
- **[New]** Google OAuth Support
  - contributed by **@Hitman666**
- **[New]** Authentication for Edit (Public Read-Only)
  - contributed by **@alexspeller**
- **[New]** Dynamic Sitemap.xml
  - contributed by **@sfoubert**
- **[New]** Custom Variables
  - contributed by **@Sparticuz**
- **[Improvement]** Multiple User Login
  - contributed by **@mohammadrafigh**
- **[Improvement]** Table of Contents (Dynamic)
  - contributed by **@Sparticuz**
- **[Misc]** Merged `Raneto-Core` module into repository
- **[Misc]** Dependency upgrades

## 2016.06.18 / v0.10.1

- **[New]** Language Translations!
  - Right to Left support contributed by **@mohammadrafigh**
  - Persian contributed by **@mohammadrafigh**
- **[New]** Docker support
  - contributed by **@prologic**
- **[Improvement]** Better small-screen layout that automatically hides the left menu
  - contributed by **@ezaze**
- **[Misc]** Upgrading raneto-core from v0.4.0 to v0.5.0

## 2016.05.22 / v0.10.0

- **[New]** Raneto Logo
  - contributed by **@mmamrila**
- **[New]** Language Translations!
  - Russian contributed by **@iam-medvedev**
  - Turkish contributed by **@bleda**
- **[New]** Metadata is editable
  - contributed by **@draptik**
- \*\*[Fixed] General BugFixes contributed by
  - **@draptik**
  - **@rogerhutchings**
  - **@dncrews**
  - **@durand**

## 2016.02.13 / v0.9.0

- **[Fixed]** Embedding images in content
  - contributed by **@helenamunoz**
- **[Fixed]** Custom homepage via index.md file
  - contributed by **@dirivero**
- **[Fixed]** Sanitizing file paths
- **[New]** German Translation / Locale
  - contributed by **@Radiergummi**
- **[New]** Authentication on Changes Only
  - contributed by **@Radiergummi**
- **[New]** Vagrant Container
  - contributed by **@draptik**
- **[New]** Category in Search Results
- **[New]** Metadata on homepage
- **[Upgraded]** Module raneto-core from v0.2.0 to v0.4.0
- **[Upgraded]** Other Dependencies
- **[Misc]** Broke up code into multiple files
- **[Misc]** Delinted Code
- **[Misc]** Overall refactor

## 2015.12.29 / v0.8.0

- **[Fixed]** URI Decoding with non-Latin characters
  - contributed by **@yaruson**
- **[Fixed]** Windows compatability (use `npm run start_win`)
- **[New]** Added Login Page to replace HTTP Basic Auth
  - contributed by **@matthiassb**
- **[New]** Added ability to run Raneto as a PM2 service
  - contributed by **@matthiassb**
- **[New]** Main Articles is now a category editable in the UI
  - contributed by **@yaruson**
- **[New]** Using NPM for client-side libraries
  - contributed by **@sbussard**
- **[Upgraded]** Improved Live Editor layout
  - contributed by **@draptik**
- **[Removed]** Bower for client-side libraries
  - contributed by **@sbussard**

## 2015.10.11 / v0.7.1

- **[New]** Theme support. Copy `themes/default/` to `themes/<new name>/` and edit.
- **[New]** Added toggle for enabling online editing of pages
- **[New]** Preparing for Raneto to be NPM-installable (see example/ for new usage)
- **[New]** Codified Bower dependencies into bower.json
- **[Upgraded]** Upgraded Bower modules in bower.json (current)
- **[Upgraded]** Upgraded Node.js modules in package.json (current)
- **[Removed]** ./bin/www script. Replace with "npm start"
- **[Removed]** Unused modules

## 2015.10.10 / v0.7.0

- **[New]** Added online editing of pages
  - contributed by **@matthiassb**
- **[New]** Added HTTP Basic authentication
  - contributed by **@eighteyes**
- **[New]** Added custom template layouts
  - contributed by **@zulfajuniadi**
- **[Fixed]** Highlight.js language detection
  - contributed by **@thurloat**
- **[Fixed]** Mobile design layout
  - contributed by **@adimitrov**
- **[Fixed]** Added config.base_url in front of all assets
  - contributed by **@valeriangalliat**

## 2014.06.09 / v0.6.0

- **[Changed]** Static files (e.g. images) can now be served from the content folder
- **[Changed]** Removed commercial licensing

## 2014.06.05 / v0.5.0

- **[New]** Changed app structure (now using raneto-core)
- **[New]** Added a content_dir config option
- **[New]** Added an analytics config option

## 2014.06.04 / v0.4.0

- **[New]** Added %image_url% support to Markdown files
- **[New]** Search queries are now highlighted in search results
- **[Changed]** Fallback to generating title from filename if no meta title is set
- **[Changed]** Moved route and error handlers to raneto.js
- **[Changed]** Make search use "/" URL
- **[Fixed]** Fixed \_\_dirname paths in Windows

## 2014.06.03 / v0.3.0

- **[New]** Added masonry layout functionality to homepage
- **[New]** Added commercial licensing

## 2014.06.02 / v0.2.0

- **[New]** Added page and category sorting functionality
- **[Fixed]** Added better handling of file reading errors in raneto.js

## 2014.06.02 / v0.1.2

- **[Changed]** Changed default copyright in config.js

## 2014.06.02 / v0.1.1

- **[New]** Added favicon
- **[Fixed]** Error page

## 2014.05.30 / v0.1.0

- Initial release

## Raneto Core Changelog

### 2015.04.22 - version 0.3.0

- [New] Add support for symlinks in content dir

### 2014.06.05 - version 0.2.0

- [New] Added formatting to doSearch results
- [Changed] Move config options to overridable array

### 2014.06.04 - version 0.1.0

- Initial release
