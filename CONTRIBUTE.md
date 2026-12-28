# Contribute

We do our best to accept all PRs that help advance the project.  
Thanks for your contributions!

## Contribution License Agreement

If you contribute code to this project, you are implicitly allowing your code to be distributed under the MIT license. You are also implicitly verifying that all code is your original work.

## Process

1. Fork the Raneto repository
1. Make your edits
1. Open a Pull Request against the `main` branch ([Here's How](https://www.digitalocean.com/community/tutorials/how-to-create-a-pull-request-on-github#create-pull-request))
1. Ensure all tests pass in the PR (and hopefully you added a few tests too?)
1. Wait for review and discussion. It's ok to bump your request after a few days to remind us if you haven't gotten a response.
1. Your code will be merged if accepted!

## Reasons for PR Rejection

1. Tests are failing according to CI Pipeline on supported Node.js versions

## Running Tests

1. `npm test`: unit tests, end-to-end tests over HTTP, lint and formatting
1. `npm run e2e`: browser tests with Playwright. Install the browser once with `npx playwright install chromium`
