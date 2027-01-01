// nock 14 installs its HTTP interceptor when it is first required. Jest gives every test file its own
// module registry, so without this each file would stack another interceptor on the shared `node:http`
// module, and `replyWithError()` would then emit its error twice (crashing the worker with an
// unhandled 'error' event). Restore the interceptor after each test file.
const nock = require("nock");

// Tests must never reach the real network: any request without a matching nock interceptor fails
// with a NetConnectNotAllowedError instead of going out.
nock.disableNetConnect();

afterAll(() => {
    nock.cleanAll();
    nock.enableNetConnect();
    nock.restore();
});
