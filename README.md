### tx-sim-risk — Explain what an Ethereum transaction will do, fast

[![CI](https://github.com/SibghatUllah1997/tx-sim-risk/actions/workflows/ci.yml/badge.svg)](https://github.com/SibghatUllah1997/tx-sim-risk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

One-liner: A tiny CLI and TypeScript library that decodes common ERC-20 calls and Solana transaction skeletons, and surfaces simple risk hints (like unlimited approvals) from raw calldata or full raw transactions.

Status: **v0.2.0**. See `docs/RELEASE-NOTES.md` for the tagged release notes.

Why it matters:
- Wallets often show hex data. It’s easy to miss risky approvals or burns.
- Quick, deterministic decoding helps reviewers and infra build guardrails before signing.

Features:
- Decode ERC-20 approve, transfer, increaseAllowance, decreaseAllowance
- Decode EIP-2612 and DAI-style `permit` signatures and flag unlimited permits (`unlimited_permit`)
- Check EIP-712 messages before you sign them (the JSON behind `eth_signTypedData_v4`): ERC-20 permits, Permit2 allowances and transfers, Seaport orders (bulk ones included), Safe transactions (`SafeTx`, with the call or batch inside decoded), token transfers by authorization (EIP-3009), and NFT permits (ERC-4494, and `PermitForAll` in Uniswap v4). A signature can hand over tokens without any transaction, so there is no calldata to look at. Flags unlimited grants, a Seaport order that pays its offerer nothing (`seaport_unpaid_order`), a domain with no chain (`typed_data_any_chain`), and fields that are shown but not signed (`typed_data_unsigned_fields`). A message counts as a permit only when its full type matches the one the contract hashes; anything else gets `unchecked_signature` and never passes `--fail-on`. Reports print the digest, so you can compare it with a hardware wallet
- Decode Uniswap Permit2 `approve` / `permit` / `permitTransferFrom`, and flag unlimited or never-expiring grants (`permit2_no_expiry`)
- Split router `multicall` and Multicall3 `aggregate*` batches, run every inner call through the same rules, and flag grants hidden inside a batch (`multicall_batched_grant`)
- Parse ERC-4337 `handleOps` UserOperations, unwrap account `execute`, and flag a paymaster or a callData approval
- Decode Gnosis Safe `execTransaction` / `execTransactionFromModule`, analyze the inner call, and flag DelegateCall, hidden grants, and unsigned owner-submitted txs. A `multiSend` batch is opened and every call in it is checked; the DelegateCall that runs it is fine only for Safe's own MultiSend contracts. A gas price set in the transaction raises `safe_gas_refund`, because the Safe then pays a refund whose size the transaction picks
- Name the calls that change the Safe itself, which move no money and are easy to sign without a second look: a new, removed, or replaced owner (`safe_signers_changed`), a threshold of one (`safe_single_signature`), a module that can spend without a signature (`safe_module_enabled`), a guard (`safe_guard_changed`), and the contract that signs in the Safe's name (`safe_fallback_handler`). Modules, guards, and handlers you vetted go quiet once they are on your allow list
- Decode Uniswap Universal Router `execute` commands, recurse into sub-plans, and flag hidden Permit2 grants (`universal_router_hidden_grant`)
- Decode Cow Protocol GPv2Settlement `settle`, recurse into interactions, and flag hidden grants (`cowswap_hidden_grant`)
- Decode 1inch Aggregation Router `swap` / `unoswapTo` / `clipperSwapTo`, recurse into executor calldata and attached permits, and flag hidden grants (`oneinch_hidden_grant`)
- Decode 0x Exchange Proxy `transformERC20` / `executeMetaTransaction` / `fillLimitOrder` (plus RFQ and OTC fills), recurse into transformer data and meta-tx calldata, and flag hidden grants (`zeroex_hidden_grant`)
- Decode Seaport `fulfillOrder` / `fulfillAdvancedOrder` / `fulfillBasicOrder`, recurse into extraData, and flag hidden grants (`seaport_hidden_grant`)
- Decode LooksRare V2 `executeTakerAsk` / `executeTakerBid` / `executeMultipleTakerBids`, recurse into additionalParameters, and flag hidden grants (`looksrare_hidden_grant`)
- Decode Blur Exchange `execute`, recurse into extraParams and extraSignature, and flag hidden grants (`blur_hidden_grant`)
- Decode Sudoswap router swaps (`swapETHForAnyNFTs`, `swapETHForSpecificNFTs`, `swapNFTsForToken`, `swapERC20ForSpecificNFTs`, and the two robust variants), flag sales that accept any output (`sudoswap_zero_min_output`), and check pairs and recipients against the phishing and block lists
- Decode Uniswap V2 Router swaps (`swapExactTokensForTokens`, `swapExactETHForTokens`, `swapExactTokensForETH`, the exact-out pair, and the fee-on-transfer variants) into `uniswap_v2` reports, flag exact-in swaps that accept any output (`uniswap_v2_zero_min_output`), and check the recipient against the phishing and block lists
- Decode Uniswap V2 Router `addLiquidity` / `addLiquidityETH` / `removeLiquidity` / `removeLiquidityETH` (and the permit / fee-on-transfer variants) into the same `uniswap_v2` reports, and flag phishing-listed LP recipients
- Decode Uniswap V3 SwapRouter and SwapRouter02 `exactInput` / `exactInputSingle` / `exactOutput` / `exactOutputSingle` into `uniswap_v3` reports, including packed multi-hop paths, flag exact-in swaps that accept any output (`uniswap_v3_zero_min_output`), and check the recipient against the phishing and block lists
- Decode SwapRouter02 `unwrapWETH9` / `sweepToken` / `refundETH` (and the WithFee variants), including when they sit inside `multicall`, and flag phishing-listed recipients
- Parse EIP-7702 type-4 authorization lists and flag delegate designations, including any-chain (`chain_id = 0`) grants
- Report raw txs with empty calldata as native ETH transfers, and flag ETH attached to a non-payable token or wallet call (`native_value_nonpayable_call`)
- Decode ERC-721 / ERC-1155 setApprovalForAll and flag operator grants
- Tell ERC-721 `approve` from ERC-20 `approve` when `--to` or a raw tx names a known NFT collection, or when the token id is an Art Blocks-style packed id. Hash ids (ENS names) on those collections are token ids, not unlimited allowances
- Flag unlimited approvals, burns to the zero address, phishing spenders, and grants to EOAs. "Unlimited" starts at 2^159, far above any real token supply, so `max - 1` or `2^255` does not slip past
- Classify spenders/operators as EOA, contract, or unknown (bytecode or known-contract map)
- Label well-known routers, bridges, tokens, and NFT collections in reports (Uniswap, Sushi, 1inch, 0x, Seaport, WETH/USDC/USDT/DAI/WBTC, Permit2, CryptoPunks/BAYC/ENS/Art Blocks, common L1 bridges)
- Check every address in the transaction against the phishing list and your block list: the contract a raw transaction calls, each target inside a batch, and every recipient, not only spenders. JSON `listedAddresses` says where each hit sits. Revoking a listed spender stays clean. The built-in phishing list is a few sample entries, so bring your own with `--config` or `phishingIndex`
- A raw transaction with calldata nobody can decode becomes an `unknown_call` report with its target, value, and selector, and `--fail-on` never passes it
- Say what was not checked: a multicall, Safe, UserOperation, router plan, settlement, or meta-transaction that carries a call no decoder recognizes gets `unchecked_call`, and the report lists where that call sits (JSON `unchecked`). Aggregator and marketplace extra data that is not a call is left alone. In a Solana transaction, the same goes for an instruction to a program this tool does not read
- Human-readable reason strings for each risk id (JSON `riskDetails` and CLI footer)
- Config-driven allow/block lists (`--config`) for trusted and banned spenders
- info/warn/high severity on each risk and on the report as a whole, plus `--fail-on <level>` to exit 2 in CI when a report reaches that level or the payload could not be decoded
- `--summary` prints one greppable line (`high 1 risk: unlimited_approval`); with `--diff` it lists only the risks the candidate adds
- `--ignore <ids>` leaves known, accepted risk ids (comma-separated) out of the report, so `--summary` and `--fail-on` only see what is left; an unknown id is an error
- `--ignore-file <path>` reads the same ids from a file, one per line with `#` comments, so a team can keep its accepted risks in version control (it adds to `--ignore`; a missing file, a typo, or a file with no ids is an error)
- `--min-severity <info|warn|high>` leaves out risks below that level, so `--min-severity high` shows only the serious ones; `--summary` and `--fail-on` see the trimmed report, and it combines with `--ignore` (an unknown level is an error)
- `--explain <risk-id>` prints the severity and reason of one risk id (`--json` for data) without needing a payload; an unknown or missing id exits 1
- `--only <ids>` keeps only the named risk ids in the report, so `--summary` and `--fail-on` only see that subset (the inverse of `--ignore`; an unknown id is an error)
- `--output <path>` writes the printed report to a file as well as stdout, so CI can keep a JSON/HTML/SARIF/text artifact (a missing or unwritable path is an error)
- `--input-file <path>` reads hex calldata, a raw EVM tx, a Solana tx, or typed data from a file (a missing, empty, or invalid file is an error); two files work with `--diff`
- `--batch-file <path>` analyzes many payloads from one file (one per line, `#` comments). Several `--input-file` / `--data` values without `--diff` are also a batch. JSON is an array, `--summary` numbers each line, and `--fail-on` uses the worst report
- `--quiet` prints nothing to stdout, so a CI log stays clean; `--fail-on` still sets the exit code, errors still go to stderr, and `--output` still writes the report
- `--strict` exits 1 when a payload is not a supported call (with or without `--fail-on`); in a batch, any unknown item fails the run
- `--jsonl` prints compact JSON, one object per line; a batch is NDJSON instead of a wrapping array, so a pipe or CI log can process each payload on its own
- `--github` prints GitHub Actions workflow commands on stderr for each finding (`::error` / `::warning` / `::notice`); `--quiet` still keeps stdout empty, and `--diff` annotates only new risks
- `--markdown` prints a Markdown findings table (severity, id, reason) for a job summary or a PR comment; a batch is numbered sections, and `--diff` tables only new risks
- `--junit` prints JUnit XML with one failed test per risk so a CI test reporter can list them; a clean report is one passing `no_risks` case, and an unknown payload is skipped
- `--csv` prints a CSV findings table (severity, id, reason); a batch adds a `payload` column, a clean report is the header alone, and `--diff` tables only new risks
- `--checkstyle` prints Checkstyle XML with one error per risk so Jenkins or GitLab can list them; `high` is error, `warn` is warning, a clean report is an empty file, and an unknown payload is an info-level `unsupported_payload`
- `--code-quality` prints GitLab Code Quality JSON (Code Climate issues) with one issue per risk; `high` is major, `warn` is minor, a clean report is `[]`, and an unknown payload is an info-level `unsupported_payload`
- `--gcc` prints GCC-style diagnostics (`file:line:column: error: id: reason`) so an editor or reviewdog can parse them; `high` is error, `warn` is warning, a clean report is empty, and `--diff` prints only new risks
- `--teamcity` prints TeamCity inspection messages with one inspection per risk; `high` is ERROR, `warn` is WARNING, a clean report is empty, and an unknown payload is an INFO `unsupported_payload`
- `--tap` prints TAP 13 with one failed test per risk so a TAP consumer can list them; a clean report is one passing `no_risks` case, and an unknown payload is skipped
- `--azure` prints Azure Pipelines logging commands with one `##vso[task.logissue]` per risk; `high` is error, `warn` is warning, a clean report is empty, and an unknown payload is a warning-level `unsupported_payload`
- `--rdjson` prints reviewdog RDJSON with one diagnostic per risk; `high` is ERROR, `warn` is WARNING, a clean report is an empty diagnostics list, and an unknown payload is an INFO `unsupported_payload`
- `--sonar` prints SonarQube Generic Issue Import JSON with one issue per risk; `high` is CRITICAL, `warn` is MAJOR, a clean report is `{ "issues": [] }`, and an unknown payload is an INFO `unsupported_payload`
- `--msbuild` prints Visual Studio / MSBuild diagnostics (`file(line,col): error CODE: reason`); `high` is error, `warn` is warning, a clean report is empty, and an unknown payload is a message-level `unsupported_payload`
- `--sast` prints a GitLab SAST report with one vulnerability per risk; `high` is Critical, `warn` is Medium, a clean report is an empty `vulnerabilities` list, and an unknown payload is an Info-level `unsupported_payload`
- `--bitbucket` prints a Bitbucket Code Insights report with one annotation per risk; `high` is HIGH, `warn` is MEDIUM, a clean report is PASSED with empty annotations, and an unknown payload is a LOW `unsupported_payload`
- `--list-risks` prints every known risk id with its severity and reason (`--json` for data), so you can see which ids `--ignore`, `--ignore-file` and `--only` accept
- Offline simulation stub for token-balance and allowance deltas (`--from` names the sender)
- Optional live `eth_call` against your own RPC (`--rpc`, plus `--to` for bare calldata and `--block`), with decoded revert reasons and a `live_call_reverted` warning; nothing touches the network without `--rpc`. `--to` also names the call target offline so NFT `approve` can be told from ERC-20
- JSON report mode for downstream tooling
- SARIF 2.1.0 output (`--sarif`) so CI can annotate findings on a pull request
- Tx diff mode (`--diff`) that compares two inputs and highlights new spenders, amounts, and risks
- Parse EIP-1559 fee fields and chainId from raw transactions (legacy, type-2, and type-4)
- Parse Solana legacy and v0 transaction skeletons (hex or base64)
- Flag Solana CPI to known-bad program ids (`solana_suspicious_cpi`)
- Decode Solana SPL Token and Token-2022 transfers, approves, revokes, mints, burns, freezes, account closes, and SetAuthority. Flag authority changes (`solana_authority_change`), a delegate that may take everything (`unlimited_approval`) or a set amount (`solana_token_delegate`), and a closed account that pays someone other than its owner (`solana_close_to_other`)
- Decode every Solana System program instruction. Flag a wallet that is handed to another program (`solana_account_assign`), which is how a drainer takes one over without a transfer in sight, and a durable nonce (`solana_durable_nonce`), which keeps a signed transaction valid for as long as someone wants to hold it
- Accounts that a v0 transaction loads from a lookup table show as `lookup:<table>[3]`, since the real key is only on chain. The instruction around them is still decoded
- Plugin interface for additional chain decoders (`defineChainDecoder`)
- Address checksum utilities
- Sample HTML report gallery, published with GitHub Pages
- Labelled example dataset of EVM and Solana inputs with expected risks (`examples/dataset/`)
- JSON Schema for `--json` report output (`schema/report.schema.json`, also `tx-sim-risk --schema`)
- README terminal screenshots generated from the dataset (`docs/examples/`)
- `--help` and `--version` without a payload
- Batteries-included tests and GitHub Actions CI

Install
- Requirements: Node.js 18+ and npm
- Setup: `npm ci`
- Build (for CLI binary in dist): `npm run build`

Library
```ts
import { decodeErc20Approve, generateJsonReport } from 'tx-sim-risk';

const data =
  '0x095ea7b30000000000000000000000007a250d5630b4cf539739df2c5dacb4c659f2488d' +
  'f'.repeat(64);
const decoded = decodeErc20Approve(data);
const report = generateJsonReport(data);
```

Quick CLI demo
```bash
# JSON report for an unlimited ERC-20 approval (risk: unlimited_approval)
node dist/cli.js --json 0x095ea7b30000000000000000000000000000000000000000000000000000000000000000ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff

# Same call with a custom allow/block list (see examples/risk-lists.json)
node dist/cli.js --config examples/risk-lists.json --json 0x095ea7b3...

# Standalone HTML report you can open in a browser
node dist/cli.js --html 0x095ea7b3... > report.html

# A message a dapp asks you to sign, saved as JSON
node dist/cli.js --input-file permit.json --fail-on high

# Solana skeleton from a base64-serialized transaction
node dist/cli.js --json <solanaTxBase64>

# Opt-in live eth_call on your RPC (raw txs carry their own to/value; checks the chain id)
node dist/cli.js --rpc https://your-rpc.example --to 0xTOKEN --from 0xSENDER --json 0x095ea7b3...
node dist/cli.js --rpc https://your-rpc.example --block finalized 0x02f8...

# SARIF 2.1.0 for GitHub code scanning (point --sarif-uri at a repo file)
node dist/cli.js --sarif --sarif-uri fixtures/tx.hex 0x095ea7b3... > results.sarif

# One-line summary for logs (severity, count, and risk ids)
node dist/cli.js --summary 0x095ea7b3...
# With --diff it lists only risks the candidate adds
node dist/cli.js --diff --summary 0x095ea7b3...limited 0x095ea7b3...unlimited

# Gate a CI step on severity: exit 2 when the report is at or above warn (or info, high)
node dist/cli.js --summary --fail-on high 0x095ea7b3...
# With --diff it fails only when the candidate adds a risk at or above the level
node dist/cli.js --diff --fail-on warn 0x095ea7b3...limited 0x095ea7b3...unlimited

# Leave an accepted risk out of the report (and out of the --fail-on check)
node dist/cli.js --summary --fail-on high --ignore unlimited_approval 0x095ea7b3...
# Or keep the accepted ids in a file (see examples/ignore-risks.txt)
node dist/cli.js --summary --fail-on high --ignore-file examples/ignore-risks.txt 0x095ea7b3...

# Only report (and gate on) the serious findings
node dist/cli.js --summary --min-severity high 0x095ea7b3...

# Explain one risk id
node dist/cli.js --explain unlimited_approval

# Keep only named risk ids (inverse of --ignore)
node dist/cli.js --summary --fail-on high --only unlimited_approval 0x095ea7b3...

# Save the printed report as a file (stdout is unchanged)
node dist/cli.js --json --output report.json 0x095ea7b3...

# Read the payload from a file instead of argv
node dist/cli.js --input-file examples/unlimited-approve.hex --summary

# Analyze many payloads from one list (JSON is an array; --fail-on uses the worst)
node dist/cli.js --batch-file examples/payload-batch.txt --summary --fail-on high

# Keep the log empty; still fail the job and save the report
node dist/cli.js --quiet --fail-on high --output report.json --input-file examples/unlimited-approve.hex

# Treat an unrecognized payload as an error (instead of a soft unknown report)
node dist/cli.js --strict --json 0xdeadbeef

# Stream a batch as NDJSON (one compact object per line)
node dist/cli.js --jsonl --batch-file examples/payload-batch.txt

# Annotate a GitHub Actions log; keep stdout empty and still fail the job
node dist/cli.js --github --quiet --fail-on high --jsonl --output reports.jsonl --input-file examples/unlimited-approve.hex

# Markdown findings table (pipe to a GitHub job summary, or --output that file)
node dist/cli.js --markdown --input-file examples/unlimited-approve.hex
node dist/cli.js --markdown --quiet --output "$GITHUB_STEP_SUMMARY" --input-file examples/unlimited-approve.hex

# JUnit XML for a CI test reporter (one failed test per risk)
node dist/cli.js --junit --output junit.xml --input-file examples/unlimited-approve.hex

# CSV findings table (pipe to a spreadsheet, or --output that file)
node dist/cli.js --csv --input-file examples/unlimited-approve.hex

# Checkstyle XML for Jenkins or GitLab (one error per risk)
node dist/cli.js --checkstyle --output checkstyle.xml --input-file examples/unlimited-approve.hex

# GitLab Code Quality JSON (Code Climate issues, one per risk)
node dist/cli.js --code-quality --output gl-code-quality.json --input-file examples/unlimited-approve.hex

# GCC-style diagnostics for an editor or reviewdog
node dist/cli.js --gcc --input-file examples/unlimited-approve.hex

# TeamCity inspections (one inspection per risk)
node dist/cli.js --teamcity --input-file examples/unlimited-approve.hex

# TAP 13 for a TAP consumer (one failed test per risk)
node dist/cli.js --tap --output results.tap --input-file examples/unlimited-approve.hex

# Azure Pipelines issues (one logissue per risk)
node dist/cli.js --azure --input-file examples/unlimited-approve.hex

# reviewdog RDJSON (one diagnostic per risk)
node dist/cli.js --rdjson --output rdjson.json --input-file examples/unlimited-approve.hex

# SonarQube Generic Issue Import JSON (one issue per risk)
node dist/cli.js --sonar --output sonar-issues.json --input-file examples/unlimited-approve.hex

# MSBuild diagnostics for Visual Studio, Rider, or a VS Code problem matcher
node dist/cli.js --msbuild --input-file examples/unlimited-approve.hex

# GitLab SAST JSON (one vulnerability per risk; upload as gl-sast-report.json)
node dist/cli.js --sast --output gl-sast-report.json --input-file examples/unlimited-approve.hex

# Bitbucket Code Insights JSON (one annotation per risk)
node dist/cli.js --bitbucket --output bitbucket-insights.json --input-file examples/unlimited-approve.hex

# See which risk ids exist (and what --ignore / --only accept), highest severity first
node dist/cli.js --list-risks
node dist/cli.js --list-risks --json

# Compare two payloads: new spenders, amounts, and risks
node dist/cli.js --diff 0x095ea7b3...limited 0x095ea7b3...unlimited

# Print the JSON Schema for --json reports
node dist/cli.js --schema

# Usage and version (no payload needed)
node dist/cli.js --help
node dist/cli.js --version
```

Worked examples
Replay three labelled dataset cases (same inputs as the screenshots below). Copy the hex from `examples/dataset/cases.json` if you want the other cases.

```bash
# Unlimited approve to the Uniswap V2 router (high: unlimited_approval)
node dist/cli.js 0x095ea7b30000000000000000000000007a250d5630b4cf539739df2c5dacb4c659f2488dffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff

# Transfer to the zero address (warn: burn_to_zero_address)
node dist/cli.js 0xa9059cbb0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000a

# Named sender so simulation deltas use the from address, not "caller"
node dist/cli.js --from 0x1111111111111111111111111111111111111111 --json 0xa9059cbb000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa00000000000000000000000000000000000000000000000000000000000000ff
```

Screenshots
These match the CLI text output. Regenerate with `npm run examples` if the decoder copy changes.

![Unlimited ERC-20 approval](docs/examples/erc20-unlimited-approve.svg)

![Transfer to the zero address](docs/examples/erc20-burn-transfer.svg)

![Solana invoke of a seed-listed drainer](docs/examples/solana-drainer-invoke.svg)

Sample HTML gallery
- `npm run pages` writes `site/index.html` plus one page per catalog sample
- Pushes to `main` deploy that gallery with GitHub Pages (see `.github/workflows/pages.yml`)

Example dataset
- `examples/dataset/cases.json` holds 89 labelled inputs (ERC-20 incl. permits and Permit2, multicall, ERC-4337, EIP-7702, Gnosis Safe, Uniswap Universal Router, CowSwap, 1inch Aggregation Router, 0x Exchange Proxy, Seaport, NFT, raw EVM txs incl. native ETH value, Solana SPL token) with the report type, risks, and severity each should produce
- Every case maps to CLI flags, e.g. `node dist/cli.js <input> --config examples/risk-lists.json --json`
- `npm run dataset` rebuilds the file from `src/datasetCases.ts` and checks every case; tests fail if the file and the builder drift
- Use it as a regression corpus or to compare another decoder: `checkDatasetFile('examples/dataset/cases.json')`
- JSON reports from those cases are checked against `schema/report.schema.json`

Example output:
```json
{
  "type": "erc20_approve",
  "payload": {
    "spender": "0x0000000000000000000000000000000000000000",
    "amount": "115792089237316195423570985008687907853269984665640564039457584007913129639935",
    "isUnlimitedApproval": true,
    "spenderKind": "unknown"
  },
  "risks": ["unlimited_approval"],
  "riskDetails": [
    {
      "id": "unlimited_approval",
      "reason": "The spender is approved for more than any holder could own, so it can move the holder's entire token balance until the allowance is revoked.",
      "severity": "high"
    }
  ],
  "severity": "high",
  "unchecked": [],
  "listedAddresses": [],
  "simulation": {
    "balances": [],
    "allowances": [
      {
        "owner": "caller",
        "spender": "0x0000000000000000000000000000000000000000",
        "mode": "set",
        "delta": null,
        "newValue": "115792089237316195423570985008687907853269984665640564039457584007913129639935",
        "wouldRevert": false
      }
    ],
    "operators": [],
    "notes": []
  }
}
```

Architecture
```mermaid
flowchart TD
    A[CLI input\nhex calldata, raw EVM tx, or Solana tx] --> P[Decoder registry\n(EVM, Solana, plugins)]
    P --> B{EVM plugin}
    B -- raw tx --> C[unwrap data + chainId]
    B -- calldata --> E[ERC-20 / NFT / Safe / Universal Router / CowSwap / 1inch / 0x decoders]
    C --> E
    P --> SOL[Solana plugin\nskeleton + ATA + CPI]
    E --> L[Allow/block lists\n(--config)]
    E --> F[Risk rules\n(unlimited approval,\nzero-address burn,\nNFT approve-all,\nphishing spender,\napproval to EOA,\nblock-listed spender,\nSafe DelegateCall)]
    L --> F
    F --> R[Reason strings + severity]
    E --> S[Simulation stub\n(balance / allowance deltas)]
    SOL --> R
    R --> G[Plain text stdout]
    R --> SUM[One-line summary (--summary)]
    R --> H[JSON report (--json)]
    H --> SCH[JSON Schema\nschema/report.schema.json]
    R --> SARIF[SARIF 2.1.0 (--sarif)]
    R --> MD[Markdown (--markdown)]
    R --> JUNIT[JUnit XML (--junit)]
    R --> CSV[CSV (--csv)]
    R --> CHECKSTYLE[Checkstyle XML (--checkstyle)]
    R --> CQ[Code Quality JSON (--code-quality)]
    R --> GCC[GCC diagnostics (--gcc)]
    R --> TC[TeamCity inspections (--teamcity)]
    R --> TAP[TAP 13 (--tap)]
    R --> AZ[Azure Pipelines (--azure)]
    R --> RDJSON[reviewdog RDJSON (--rdjson)]
    R --> SONAR[SonarQube issues (--sonar)]
    R --> MSBUILD[MSBuild diagnostics (--msbuild)]
    R --> SAST[GitLab SAST (--sast)]
    R --> BITBUCKET[Bitbucket Code Insights (--bitbucket)]
    R --> DIFF[Tx diff (--diff)]
    S --> G
    S --> H
    R --> W[HTML report (--html)]
    S --> W
    W --> GALLERY[Sample gallery\nnpm run pages]
```

Testing
- `npm test` runs unit tests with Vitest, plus end-to-end CLI tests under `tests/e2e/` that compile the CLI once and run it as a child process (text, `--json`, `--html`, `--sarif`, `--summary`, `--diff`, `--only`, `--output`, `--input-file`, `--batch-file`, `--quiet`, `--strict`, `--jsonl`, `--github`, `--markdown`, `--junit`, `--csv`, `--checkstyle`, `--code-quality`, `--gcc`, `--teamcity`, `--tap`, `--azure`, `--rdjson`, `--sonar`, `--msbuild`, `--sast`, `--bitbucket`, stdin, raw tx, Solana, `--schema`, and error exit codes), plus a replay of every example dataset case
- Dataset JSON reports are checked against `schema/report.schema.json`
- `npm run pages` regenerates the sample HTML gallery under `site/`
- `npm run examples` regenerates the README terminal screenshots under `docs/examples/`
- CI: see the badge above for the latest status

Roadmap
- See `ROADMAP.md`

License
- MIT — see `LICENSE`

