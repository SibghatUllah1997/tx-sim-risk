### 30-day Roadmap

- [x] Day 1: Repo scaffolding, CI, initial EVM approve decoder + tests
- [x] Day 2: CLI scaffold to load hex tx input and print analysis
- [x] Day 3: Add ERC-20 transfer decoder and basic risk checks
- [x] Day 4: Add support for increaseAllowance/decreaseAllowance detection
- [x] Day 5: Introduce simple JSON report format
- [x] Day 6: Add address checksum validation utilities
- [x] Day 7: Implement gas/fee parsing from raw tx (EIP-1559)
- [x] Day 8: Support Trezor/Ledger-style raw tx input parsing
- [x] Day 9: Integrate chainId handling (EIP-155)
- [x] Day 10: Add ERC-721 approveAll detection
- [x] Day 11: Add ERC-1155 setApprovalForAll detection
- [x] Day 12: Risk rule: approvals to known phishing addresses list
- [x] Day 13: Risk rule: approvals to EOAs vs contract addresses
- [x] Day 14: Add human-readable reason strings for each risk
- [x] Day 15: Implement basic simulation stub (balance/allowance deltas)
- [x] Day 16: Add viem-based ABI decoding for common ERC ABIs
- [x] Day 17: Add config-driven allow/block lists
- [x] Day 18: Add output severities (info/warn/high)
- [x] Day 19: Add HTML report renderer
- [x] Day 20: Add GitHub Pages publishing for sample reports
- [x] Day 21: Wire simple Solana tx skeleton parsing (web3.js)
- [x] Day 22: Add Solana associated token account detection
- [x] Day 23: Risk rule: Solana CPI to suspicious program IDs
- [x] Day 24: Add plugin interface for new chain decoders
- [x] Day 25: Add E2E tests for CLI flows
- [x] Day 26: Add example dataset and fixtures
- [x] Day 27: Add JSON schema for report output
- [x] Day 28: Add README examples and screenshots
- [x] Day 29: Polish docs, comments, and code quality
- [x] Day 30: Tag v0.1.0 and write release notes

### Phase 2

More decoders and report formats, still one small shippable step per day. Default analysis stays offline. Use existing audited libraries (`viem`, `@solana/web3.js`) and do not hand-roll cryptography.

- [x] Day 31: Decode EIP-2612 `permit` and DAI-style permit, and flag unlimited permit allowances
- [x] Day 32: Decode Uniswap Permit2 `approve` / `permit` / `permitTransferFrom` and surface spender and expiration risks
- [x] Day 33: Decode `multicall` / `multicall3` and recursively analyze inner calls for the same risks
- [x] Day 34: Parse ERC-4337 UserOperation fields and flag a paymaster or a callData approval
- [x] Day 35: Parse EIP-7702 authorization lists on type-4 transactions and flag broad delegate designations
- [x] Day 36: Decode native ETH value transfers (empty vs non-empty calldata) and flag surprise contract calls with value
- [x] Day 37: Add a known-router / bridge / token label catalog so reports can name common spenders
- [x] Day 38: Decode Solana SPL token Transfer / TransferChecked / SetAuthority and flag authority changes
- [x] Day 39: Optional live `eth_call` simulation behind an explicit RPC flag, keeping the default fully offline
- [x] Day 40: Add SARIF output so CI can annotate findings on a pull request
- [x] Day 41: Add a tx diff mode that compares two inputs and highlights new spenders, amounts, and risks
- [x] Day 42: Tag a v0.2.0 release with notes covering Permit2, multicall, and account-abstraction coverage

### Phase 3

More nested envelopes after v0.2.0. Default analysis stays offline. Use existing audited libraries (`viem`, `@solana/web3.js`) and do not hand-roll cryptography.

- [x] Day 43: Decode Gnosis Safe `execTransaction` / `execTransactionFromModule` and recursively analyze inner calldata
- [x] Day 44: Flag Safe `DELEGATECALL`, grants hidden inside the envelope, and unsigned or phishing-listed targets
- [x] Day 45: Decode Uniswap Universal Router `execute` commands and recursively analyze inner Permit2 grants and sub-plans
- [x] Day 46: Flag Permit2 grants hidden inside `execute`, and sweeps/unwraps to phishing-listed recipients
- [x] Day 47: Decode Cow Protocol GPv2Settlement `settle` / `setPreSignature` / `invalidateOrder` and recursively analyze inner interactions
- [x] Day 48: Flag CowSwap grants hidden inside interactions, and trades/interactions targeting phishing-listed addresses
- [x] Day 49: Decode 1inch Aggregation Router `swap` / `unoswapTo` / `clipperSwapTo` (and WithPermit variants) and recursively analyze inner executor calldata and attached permits
- [x] Day 50: Flag 1inch grants hidden inside the envelope, and swaps targeting phishing-listed recipients
- [x] Day 51: Decode 0x Exchange Proxy `transformERC20` / `executeMetaTransaction` (and V2) / `fillLimitOrder` / `fillRfqOrder` / `fillOtcOrder` and recursively analyze inner transformer data and meta-tx calldata
- [x] Day 52: Flag 0x grants hidden inside the envelope, and fills targeting phishing-listed takers or fee recipients

### Phase 4

Marketplace fills after the aggregator envelopes. Default analysis stays offline. Use existing audited libraries (`viem`, `@solana/web3.js`) and do not hand-roll cryptography.

- [x] Day 53: Decode Seaport `fulfillOrder` / `fulfillAdvancedOrder` / `fulfillBasicOrder` (and the efficient basic-order selector) and recursively analyze advanced-order extraData
- [x] Day 54: Flag grants hidden inside extraData, and considerations / additional recipients targeting phishing-listed addresses
- [x] Day 55: Decode LooksRare V2 `executeTakerAsk` / `executeTakerBid` / `executeMultipleTakerBids` and recursively analyze `additionalParameters`
- [x] Day 56: Flag grants hidden inside `additionalParameters`, and recipients / affiliates targeting phishing-listed addresses

### Phase 5

Another marketplace fill after LooksRare. Default analysis stays offline. Use existing audited libraries (`viem`, `@solana/web3.js`) and do not hand-roll cryptography.

- [x] Day 57: Decode Blur Exchange `execute` into sell and buy orders and recursively analyze `extraParams` and `extraSignature`
- [x] Day 58: Flag grants hidden inside `extraParams` / `extraSignature`, and traders / fee recipients targeting phishing-listed addresses

### Phase 6

NFT AMM routers after the order-book marketplaces. Default analysis stays offline. Use existing audited libraries (`viem`, `@solana/web3.js`) and do not hand-roll cryptography.

- [x] Day 59: Decode Sudoswap router buys and sales (including the robust variants) into `sudoswap` reports
- [x] Day 60: Flag sales that accept a zero minimum output, and pairs / recipients targeting phishing-listed addresses

### Phase 7

CI ergonomics after the marketplace decoders. Default analysis stays offline.

- [x] Day 61: Add `--fail-on <level>` so CI can fail a run on warn or high findings
- [x] Day 62: Add `--summary` so CI logs can print one line with severity, risk count, and risk ids
- [x] Day 63: Add `--ignore <ids>` so accepted risk ids can be left out of a report and out of the `--fail-on` check
- [x] Day 64: Add `--ignore-file <path>` so a team can keep its accepted risk ids in one file
- [x] Day 65: Add `--list-risks` so a team can see every risk id, its severity and its reason before writing an ignore list
- [x] Day 66: Add `--min-severity <level>` so a report can show only risks at or above warn or high
- [x] Day 67: Add `--explain <risk-id>` so one risk id can be looked up with its severity and reason
- [x] Day 68: Add `--only <ids>` so a report can keep only named risk ids, and `--fail-on` only sees those
- [x] Day 69: Add `--output <path>` so CI can write the printed report to a file
- [x] Day 70: Add `--input-file <path>` so CI can pass a payload from a file (hex calldata, raw EVM tx, or Solana tx) instead of argv
- [x] Day 71: Add `--batch-file <path>` so a team can analyze many payloads from one file (one per line, `#` comments); several `--input-file` / `--data` values without `--diff` are also a batch, and `--fail-on` uses the worst report

### Phase 8

CI log hygiene after batch analysis. Default analysis stays offline.

- [x] Day 72: Add `--quiet` so CI can keep `--fail-on` and `--output` without printing the report to stdout (errors still go to stderr)
- [x] Day 73: Add `--strict` so an unknown or unsupported payload exits 1 instead of a soft unknown report; in a batch, any unknown item fails the run
- [x] Day 74: Add `--jsonl` so a batch prints one compact JSON object per line (and a single payload prints one compact object) instead of a pretty-printed wrapping array
- [x] Day 75: Add `--github` so findings print as GitHub Actions workflow commands on stderr (`::error` / `::warning` / `::notice`) and `--quiet` still keeps stdout empty

### Phase 9

CI report formats after GitHub annotations. Default analysis stays offline.

- [x] Day 76: Add `--markdown` so CI can print a Markdown findings table (severity, id, reason) for a job summary or a PR comment; `--quiet` still keeps stdout empty, `--output` writes the same bytes, and `--diff` tables only new risks
- [x] Day 77: Add `--junit` so CI can print a JUnit XML report with one failed test per risk (a clean report is one passing `no_risks` case; an unknown payload is skipped); `--fail-on` still sets the exit code

### Phase 10

Spreadsheet and Jenkins-style reports after JUnit. Default analysis stays offline.

- [x] Day 78: Add `--csv` so CI can print a CSV findings table (severity, id, reason); `--quiet` still keeps stdout empty, `--output` writes the same bytes, and `--diff` tables only new risks
- [x] Day 79: Add `--checkstyle` so Jenkins or GitLab can ingest Checkstyle XML with one error per risk (`high` is error, `warn` is warning); a clean report is an empty file, and an unknown payload is an info-level `unsupported_payload`; `--fail-on` still sets the exit code

### Phase 11

GitLab Code Quality, editor diagnostics, and TeamCity after Checkstyle. Default analysis stays offline.

- [x] Day 80: Add `--code-quality` so GitLab can ingest a Code Climate JSON report with one issue per risk (`high` is major, `warn` is minor); a clean report is `[]`, and an unknown payload is an info-level `unsupported_payload`; `--fail-on` still sets the exit code
- [x] Day 81: Add `--gcc` so editors and reviewdog can parse GCC-style diagnostics (`file:line:column: error: id: reason`); `--quiet` still keeps stdout empty, `--output` writes the same bytes, and `--diff` prints only new risks
- [x] Day 82: Add `--teamcity` so TeamCity can list each risk as an inspection (`high` is ERROR, `warn` is WARNING); a clean report is empty, and an unknown payload is an INFO `unsupported_payload`; `--fail-on` still sets the exit code

### Phase 12

TAP and Azure Pipelines after TeamCity. Default analysis stays offline.

- [x] Day 83: Add `--tap` so CI can print TAP 13 with one failed test per risk (a clean report is one passing `no_risks` case; an unknown payload is skipped); `--fail-on` still sets the exit code
- [x] Day 84: Add `--azure` so Azure Pipelines can log each risk as a `##vso[task.logissue]` command (`high` is error, `warn` is warning); a clean report is empty, and an unknown payload is a warning-level `unsupported_payload`; `--fail-on` still sets the exit code

### Phase 13

reviewdog RDJSON and SonarQube after Azure. Default analysis stays offline.

- [x] Day 85: Add `--rdjson` so reviewdog can ingest RDJSON with one diagnostic per risk (`high` is ERROR, `warn` is WARNING); a clean report is an empty diagnostics list, and an unknown payload is an INFO `unsupported_payload`; `--fail-on` still sets the exit code
- [x] Day 86: Add `--sonar` so SonarQube can ingest Generic Issue Import JSON with one issue per risk (`high` is CRITICAL, `warn` is MAJOR); a clean report is `{ "issues": [] }`, and an unknown payload is an INFO `unsupported_payload`; `--fail-on` still sets the exit code

### Phase 14

Visual Studio, GitLab SAST, and Bitbucket after SonarQube. Default analysis stays offline.

- [x] Day 87: Add `--msbuild` so Visual Studio, Rider, or a VS Code problem matcher can parse `file(line,col): error CODE: reason` (`high` is error, `warn` is warning); a clean report is empty, and an unknown payload is a message-level `unsupported_payload`; `--fail-on` still sets the exit code
- [x] Day 88: Add `--sast` so GitLab can ingest a SAST report with one vulnerability per risk (`high` is Critical, `warn` is Medium); a clean report is an empty `vulnerabilities` list, and an unknown payload is an Info-level `unsupported_payload`; `--fail-on` still sets the exit code
- [x] Day 89: Add `--bitbucket` so Bitbucket Code Insights can ingest a report with one annotation per risk (`high` is HIGH, `warn` is MEDIUM); a clean report is PASSED with empty annotations, and an unknown payload is a LOW `unsupported_payload`; `--fail-on` still sets the exit code

### Phase 15

Classic Uniswap V2 Router swaps after the marketplace and aggregator envelopes. Default analysis stays offline. Use existing audited libraries (`viem`, `@solana/web3.js`) and do not hand-roll cryptography.

- [x] Day 90: Decode Uniswap V2 Router `swapExactTokensForTokens` / `swapExactETHForTokens` / `swapExactTokensForETH` (and the exact-out and fee-on-transfer variants) into `uniswap_v2` reports
- [x] Day 91: Flag swaps whose `amountOutMin` is zero, and recipients targeting phishing-listed addresses
- [x] Day 92: Decode `addLiquidity` / `addLiquidityETH` / `removeLiquidity` / `removeLiquidityETH` (and the permit / fee-on-transfer variants) and flag phishing-listed `to` recipients

### Phase 16

Uniswap V3 SwapRouter after the V2 router. Default analysis stays offline. Use existing audited libraries (`viem`, `@solana/web3.js`) and do not hand-roll cryptography.

- [x] Day 93: Decode Uniswap V3 SwapRouter and SwapRouter02 `exactInput` / `exactInputSingle` / `exactOutput` / `exactOutputSingle` into `uniswap_v3` reports, including packed multi-hop paths
- [x] Day 94: Flag exact-in swaps whose `amountOutMinimum` is zero, and recipients targeting phishing-listed addresses
- [x] Day 95: Decode SwapRouter02 `multicall` wrapping of those swaps, plus `unwrapWETH9` / `sweepToken` / `refundETH`, and flag phishing-listed recipients

### Phase 17

Finish v1. The decoder list is long enough; the gaps are in what a report promises. No new output formats and no new protocol envelopes until these are done.

- [x] Never report a wrapper as clean when it carries a call nobody decoded or opened (`unchecked_call`, the depth limit for every wrapper, `--fail-on` on an unknown payload)
- [x] Treat a near-max allowance as unlimited, in `approve`, `increaseAllowance`, permits, and Permit2
- [x] Check the target and recipient of every call, not only spenders, and report a raw transaction even when its calldata is unknown
- [x] Tell an ERC-721 `approve` from an ERC-20 one when the target or token id gives it away
- [x] Read EIP-712 typed data: ERC-20 permits, Permit2, and Seaport orders are signed off-chain and never reach a calldata decoder
- [x] Open Safe `multiSend` batches, so an approval cannot hide behind a harmless first call
- [x] More signed messages: Safe transactions (`SafeTx`, with the inner call decoded), token transfers by authorization (EIP-3009), and NFT permits (ERC-4494)
- [x] Name the calls that change a Safe itself: owners, threshold, modules, guard, and fallback handler
- [x] Solana: SPL approvals, account closes, and accounts that only resolve through a lookup table
- [ ] Solana: System transfers and assigns, and say so when an instruction was not read
- [ ] Real mainnet transactions as fixtures, with their hashes
- [ ] Keep the text, JSON, SARIF, Markdown, and GitHub outputs and drop the near-duplicates; rewrite the README around what the tool checks and what it cannot
