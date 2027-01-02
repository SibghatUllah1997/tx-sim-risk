## 2027-01-02

- Name the calls that change a Safe itself, as `safe_change` reports: adding, removing, or replacing an owner, the threshold, modules, both guards, and the fallback handler. They were `unchecked_call` before. They are read in a sent `execTransaction`, in a `SafeTx` that is still being signed, and inside a `multiSend` batch.
- New risks. `safe_module_enabled` (high): a module sends transactions with no owner signing. `safe_single_signature` (high): the call leaves a threshold of one. `safe_fallback_handler` (high): this contract answers when a token or exchange asks whether the Safe signed something, so a hostile one can approve permits and orders. `safe_signers_changed` and `safe_guard_changed` are warnings.
- The call does not say what the threshold was before, so a report shows the new number and cannot tell you that it went down.
- A module, guard, or handler on your allow list is not flagged. A change of signers always is. The address that gains a role is checked against the phishing and block lists, and the one that loses it is not.

- Decode SPL Token approve, revoke, mint, burn, close, freeze, and thaw, in both token programs. An approve raises `unlimited_approval` from half of the largest amount up, and `solana_token_delegate` (warn) below that. `solana_close_to_other` (warn) flags a closed account that pays someone other than its owner, which for wrapped SOL is the whole balance.
- A token instruction with an account from a lookup table, or with spare bytes at the end, was left out of the report without a word. The network runs both, so a transfer or an authority change could hide that way. Accounts from a lookup table now show as `lookup:<table>[3]` in `accounts`, where they were an empty string.
- Decode all thirteen System program instructions, in `payload.systemInstructions`. `solana_account_assign` (high) flags a wallet signed over to another program: no money moves, but from then on the program controls it. `solana_durable_nonce` (warn) flags a transaction whose first instruction advances a nonce, because it does not expire once signed.
- A Solana transaction that calls a program no rule reads gets `unchecked_call`, with the program in `unchecked`. That includes swaps and most app calls, which used to come out as `info 0 risks`. The same goes for token instructions this tool does not know, such as most Token-2022 extensions. Compute budget, memo, and account set-up instructions stay quiet.
- `--diff` lowercased Solana addresses, which made them useless to copy and treated two keys that differ only in case as one.

## 2027-01-01

- Read three more messages to sign. A `SafeTx` is what the owners of a Safe approve before anyone can send it: the call inside, batches included, gets the same rules as a sent `execTransaction`, in `payload.safeTx`. An EIP-3009 `TransferWithAuthorization` is a whole token payment in one signature, so its recipient is checked, in `payload.payment`. An ERC-4494 `Permit` gives one NFT away and is no longer an `unchecked_signature`. Uniswap v4's `PermitForAll` raises `erc721_approve_all`.
- `safe_gas_refund` (warn) flags a Safe transaction, signed or sent, that sets a gas price. The Safe then pays `(gas used + baseGas) * gasPrice` to an address the transaction names, in any token.
- Grants in a `typed_data` report have a `tokenId`, null unless the grant is for one NFT.
- Open Safe `multiSend` batches. A Safe sends every batch through one, as calls packed into a single `bytes` value, so until now a batch was one `unchecked_call`. Each call gets its own report, and an approval behind a harmless transfer raises `multicall_batched_grant` and `safe_hidden_grant`. A batch whose bytes do not add up stays unchecked instead of being read in part.
- The DelegateCall that runs a batch no longer raises `safe_delegatecall` when it goes to one of Safe's own MultiSend contracts (1.1.1, 1.3.0, 1.4.1). A copy at another address still does, and so does a DelegateCall inside the batch.
- Calls in a `multicall` report have an `operation` field, which is null for batches other than `multiSend`.

## 2026-12-31

- Read EIP-712 typed data, the JSON a dapp passes to `eth_signTypedData_v4`, from an argument, a file, a batch line, or stdin. ERC-20 permits (EIP-2612 and DAI), Permit2 allowances and transfers, and Seaport orders become `typed_data` reports with every spender, amount, and order. Permit2 batches and Seaport bulk orders are opened in full.
- A message is recognized by its whole type string, because that is what the contract hashes. A `Permit` with other fields is not treated as a permit. It gets `unchecked_signature`, and `--fail-on` exits 2 for it.
- `seaport_unpaid_order` (high) flags a signed order that gives items away and guarantees its offerer nothing worth having: no payment, 1 wei, a price that falls to zero, or money that goes to someone else. It cannot tell what an NFT is worth, and a sale paid out to a second wallet of your own is flagged too.
- `typed_data_any_chain` flags a signed domain without a chain id, and `typed_data_unsigned_fields` lists fields in the JSON that the signature does not cover.
- A message that cannot be signed as it stands, for example with a missing field or an amount JSON has already rounded, exits 1 with the reason.
- Tell ERC-721 `approve` from ERC-20 `approve` when the call target is a known NFT collection (CryptoPunks, BAYC, ENS, Art Blocks, and others) or when the second argument is an Art Blocks-style packed token id. Hash ids on those collections no longer raise `unlimited_approval`.
- `--to` names the collection for bare calldata without `--rpc`. Raw transactions and inner Safe, Multicall3, and UserOperation calls pass their own target. Marked the Phase 17 ERC-721 approve item done.

## 2026-12-30

- Flag Uniswap V3 exact-in swaps whose `amountOutMinimum` is zero (`uniswap_v3_zero_min_output`). Recipients on the phishing or block list still raise `phishing_spender`.
- Decode SwapRouter02 `unwrapWETH9` / `sweepToken` / `refundETH` (and the WithFee variants) into the same `uniswap_v3` reports, including when a `multicall` wraps them around a swap, and flag phishing-listed recipients. Marked Days 94–95 done.

## 2026-12-29

- Treat an allowance of 2^159 or more as unlimited, instead of only the exact maximum. `approve(max - 1)` and `approve(2^255)` used to come out with no amount risk. The same rule now covers EIP-2612 permits, Permit2, and Universal Router permits.
- `increaseAllowance` with an unlimited amount raises `unlimited_approval`. It had no amount check at all.
- A deadline or expiration past the year 2286 counts as never expiring, which also catches one given in milliseconds.
- Check every address in a transaction against the phishing and block lists. A transfer to a listed address, a raw transaction sent to one, and a listed target inside a batch were all silent before. They raise `phishing_spender` / `blocklisted_spender`, and reports list each hit with its path in `listedAddresses`. Revoking a listed spender is still clean.
- A raw transaction with unknown calldata, or one that creates a contract, is now an `unknown_call` report with its target, value, and selector instead of no report at all. `--fail-on` still exits 2 for it.
- Raise `unchecked_call` when a multicall, Safe, UserOperation, router plan, settlement, or meta-transaction carries a call no decoder recognizes. These used to come out as `info 0 risks`, for example a Safe calling `enableModule`. Reports list each one in `unchecked`, with its path, target, and selector.
- Raise `multicall_depth_limit` for every wrapper that hits the nesting limit, not only nested multicalls. Four Safes around an unlimited approval no longer look clean.
- `--fail-on` now exits 2 for a payload that could not be decoded, and `--summary` prints `unknown, not checked` for it.

## 2026-12-28

- Decode Uniswap V3 SwapRouter and SwapRouter02 `exactInput` / `exactInputSingle` / `exactOutput` / `exactOutputSingle` into `uniswap_v3` reports, with packed multi-hop paths, pool fees, and amount limits in JSON, text, and HTML.
- SwapRouter calls keep the deadline on the swap; SwapRouter02 leaves it null. Recipients on the phishing or block list still raise `phishing_spender`. Marked Day 93 done.

## 2026-12-27

- Decode Uniswap V2 Router `addLiquidity` / `addLiquidityETH` / `removeLiquidity` / `removeLiquidityETH` (and the permit / fee-on-transfer variants) into `uniswap_v2` reports, with pair tokens, LP amounts, and limits in JSON, text, and HTML.
- Flag liquidity calls whose `to` recipient is on the phishing or block list (`phishing_spender`). Marked Day 92 done.

## 2026-12-26

- Decode Uniswap V2 Router swaps (`swapExactTokensForTokens`, `swapExactETHForTokens`, `swapExactTokensForETH`, the exact-out pair, and the fee-on-transfer variants) into `uniswap_v2` reports, with path, recipient, and amount limits in JSON, text, and HTML.
- Flag exact-in swaps whose `amountOutMin` is zero (`uniswap_v2_zero_min_output`) and reuse phishing/block-list checks on the recipient. Marked Days 90–91 done.

## 2026-12-25

- Add `--msbuild`: print Visual Studio / MSBuild diagnostics (`file(line,col): error CODE: reason`) so an editor or CI can list them. `high` is error, a clean report is empty, and an unknown payload is a message-level `unsupported_payload`.
- Add `--sast`: print a GitLab SAST report with one vulnerability per risk. `high` is Critical, a clean report is an empty `vulnerabilities` list, and an unknown payload is an Info-level `unsupported_payload`.
- Add `--bitbucket`: print a Bitbucket Code Insights report with one annotation per risk. `high` is HIGH, a clean report is PASSED with empty annotations, and an unknown payload is a LOW `unsupported_payload`. Marked Days 87–89 done.

## 2026-12-24

- Add `--rdjson`: print reviewdog RDJSON with one diagnostic per risk so reviewdog can list them. `high` is ERROR, a clean report is an empty diagnostics list, and an unknown payload is an INFO `unsupported_payload`.
- Add `--sonar`: print SonarQube Generic Issue Import JSON with one issue per risk. `high` is CRITICAL, a clean report is `{ "issues": [] }`, and an unknown payload is an INFO `unsupported_payload`. Marked Days 85–86 done.

## 2026-12-23

- Add `--tap`: print TAP 13 with one failed test per risk so a TAP consumer can list them. A clean report is one passing `no_risks` case; an unknown payload is skipped; `--diff` fails only on new risks.
- Add `--azure`: print Azure Pipelines `##vso[task.logissue]` commands with one issue per risk. `high` is error, a clean report is empty, and an unknown payload is a warning-level `unsupported_payload`. Marked Days 83–84 done.

## 2026-12-22

- Add `--code-quality`: print GitLab Code Quality JSON (Code Climate issues) with one issue per risk. `high` is major, a clean report is `[]`, `--diff` lists only new risks, and `--output` writes the same bytes.
- Add `--gcc`: print GCC-style diagnostics (`file:line:column: error: id: reason`) so an editor or reviewdog can parse them. A clean report is empty.
- Add `--teamcity`: print TeamCity inspection messages with one inspection per risk. A clean report is empty; an unknown payload is an INFO `unsupported_payload`. Marked Days 80–82 done.

## 2026-12-21

- Add `--csv`: print a CSV findings table (severity, id, reason). A batch adds a `payload` column, a clean report is the header alone, `--diff` tables only new risks, and `--output` writes the same bytes.
- Add `--checkstyle`: print Checkstyle XML with one error per risk so Jenkins or GitLab can list them. A clean report is an empty file; an unknown payload is an info-level `unsupported_payload`. Marked Days 78–79 done.

## 2026-12-19

- Add `--markdown`: print a Markdown findings table (severity, id, reason) for a GitHub job summary or a PR comment. A batch is numbered sections, `--diff` tables only new risks, and `--output` writes the same bytes.
- Add `--junit`: print JUnit XML with one failed test per risk so a CI test reporter can list them. A clean report is one passing case; an unknown payload is skipped. Marked Days 76–77 done.

## 2026-12-18

- Add `--jsonl`: print compact JSON, one object per line. A batch is NDJSON instead of a wrapping array, so a CI log or a pipe can process each payload on its own. `--output` writes the same bytes.
- Add `--github`: print GitHub Actions workflow commands on stderr for each finding (`::error` / `::warning` / `::notice`). `--quiet` still keeps stdout empty, `--diff` annotates only new risks, and `--fail-on` still sets the exit code. Marked Days 74–75 done.

## 2026-12-17

- Add `--quiet`: print nothing to stdout so a CI log stays clean. `--fail-on` still sets the exit code, errors still go to stderr, and `--output` still writes the report.
- Add `--strict`: an unknown or unsupported payload exits 1 instead of a soft unknown report. In a batch, any unknown item fails the run. Marked Days 72–73 done.

## 2026-12-16

- Add `--input-file <path>`: read hex calldata, a raw EVM tx, or a Solana tx from a file so CI does not have to put a huge blob on the command line. A missing, empty, or unreadable file exits 1. Two files work with `--diff`.
- Add `--batch-file <path>`: one payload per line (`#` comments allowed). Several `--input-file` or `--data` values without `--diff` are also a batch. JSON prints an array, `--summary` numbers each line, and `--fail-on` uses the worst report. Marked Days 70–71 done.

## 2026-12-15

- Add `--only <ids>`: keep only those risk ids in the report (the inverse of `--ignore`). `--summary`, `--sarif` and `--fail-on` all see the focused report. It runs after `--ignore` and before `--min-severity`. An unknown id exits 1.
- Add `--output <path>`: write the same bytes printed to stdout into that file, so a CI step can keep a JSON, HTML, SARIF or text artifact. A missing path or an unwritable file exits 1. Marked Days 68–69 done.

## 2026-12-14

- Add `--explain <risk-id>`: prints one risk id with its severity and plain-English reason, and exits 0 without needing a payload. `--json` prints the same detail as data. Upper case and surrounding spaces are accepted.
- An unknown id exits 1 and lists the known ids, and a missing id exits 1. Add `explainRisk` and `explainFromArgv` to the public API. Marked Day 67 done.

## 2026-12-11

- Add `--min-severity <info|warn|high>`: risks below the level are dropped from the report before anything is printed, and the severity roll-up is recomputed. `--summary`, `--sarif` and `--fail-on` all see the trimmed report, and with `--diff` it applies to both payloads.
- It runs after `--ignore` / `--ignore-file`, so the two combine. A missing or unknown level exits 1. Add `withMinSeverity` and `minSeverityFromArgv` to the public API. Marked Day 66 done.

## 2026-12-10

- Add `--list-risks`: prints every known risk id with its severity and reason, highest severity first, then exits 0 without needing a payload. `--json` prints the same list as data. It shows which ids `--ignore` and `--ignore-file` accept.
- Add `listKnownRisks` and `formatRiskList` to the public API. Marked Day 65 done.

## 2026-12-09

- Add `--ignore-file <path>`: reads risk ids to leave out from a file, one per line, with `#` comments on their own line or after an id. It adds to `--ignore`, and works with `--diff`, `--summary` and `--fail-on` the same way.
- A missing file, a file with no ids, or an unknown id (reported with its line number) exits 1. Add `parseIgnoreFile` to the public API and an example list in `examples/ignore-risks.txt`. Marked Day 64 done.

## 2026-12-08

- Add `--ignore <ids>`: comma-separated risk ids are dropped from the report before anything is printed, and severity is recomputed. `--summary`, `--sarif` and `--fail-on` all see the waived report.
- With `--diff` the waiver applies to both payloads. An unknown id exits 1 and lists the known ones, so a typo cannot silently waive nothing. Add `parseIgnoreList` and `withoutRisks` to the public API. Marked Day 63 done.

## 2026-12-07

- Add `--summary`: the CLI prints one greppable line with the report severity, the risk count, and the risk ids (`high 1 risk: unlimited_approval`). A clean report is `info 0 risks`.
- With `--diff`, `--summary` lists only the risks the candidate adds (`added 1 risk: …`). `--fail-on` still works with `--summary`. Marked Day 62 done.

## 2026-12-03

- Add `--fail-on <info|warn|high>`: the CLI still prints the report, then exits 2 when its severity is at or above that level, so a CI step can fail on findings. A bad or missing level exits 1 instead of silently skipping the gate.
- With `--diff`, `--fail-on` fails only when the candidate adds a risk at or above the level, so an old finding that is still there does not break the build.
- Add `parseSeverity` and `severityAtLeast` to the public API. Marked Day 61 done.

## 2026-12-02

- Decode Sudoswap router `swapETHForAnyNFTs`, `swapETHForSpecificNFTs`, `swapNFTsForToken`, `swapERC20ForSpecificNFTs`, `robustSwapETHForSpecificNFTs`, and `robustSwapNFTsForToken` into `sudoswap` reports, with text, HTML and JSON Schema output.
- Flag sales whose minimum output is zero (`sudoswap_zero_min_output`) and reuse phishing/block-list checks on pairs and recipients. Marked Days 59–60 done.

## 2026-12-01

- Decode Blur Exchange `execute` into `blur` reports, and recursively analyze `extraParams` and `extraSignature`.
- Flag an approval hidden inside those bytes (`blur_hidden_grant`) and reuse phishing/block-list checks on traders and fee recipients. Marked Days 57–58 done.

## 2026-11-30

- Decode LooksRare V2 `executeTakerAsk`, `executeTakerBid`, and `executeMultipleTakerBids` into `looksrare` reports, and recursively analyze `additionalParameters`.
- Flag an approval hidden inside `additionalParameters` (`looksrare_hidden_grant`) and reuse phishing/block-list checks on taker recipients and affiliates. Marked Days 55–56 done.

## 2026-11-26

- Decode Seaport `fulfillOrder`, `fulfillAdvancedOrder`, and `fulfillBasicOrder` (including the efficient basic-order selector) into `seaport` reports, and recursively analyze advanced-order extraData.
- Flag an approval hidden inside extraData (`seaport_hidden_grant`) and reuse phishing/block-list checks on consideration recipients, leftover recipients, and additional payouts. Marked Days 53–54 done.

## 2026-11-25

- Decode 0x Exchange Proxy `transformERC20`, `executeMetaTransaction` / `executeMetaTransactionV2`, and native `fillLimitOrder` / `fillRfqOrder` / `fillOtcOrder` into `zeroex` reports, and recursively analyze transformer data and meta-tx calldata.
- Flag an approval hidden inside the envelope (`zeroex_hidden_grant`) and reuse phishing/block-list checks on exclusive takers, fee recipients, senders, and tx origins. Marked Days 51–52 done.

## 2026-11-24

- Decode 1inch Aggregation Router V5 `swap`, `unoswapTo`, and `clipperSwapTo` (plus the WithPermit variants) into `oneinch` reports, and recursively analyze attached permit bytes and executor calldata.
- Flag an approval or permit hidden inside the envelope (`oneinch_hidden_grant`) and reuse phishing/block-list checks on swap destinations, unoswap recipients, and executors. Marked Days 49–50 done.

## 2026-11-23

- Decode Cow Protocol GPv2Settlement `settle`, `setPreSignature`, and `invalidateOrder` into `cowswap` reports, and recursively analyze each interaction's inner calldata.
- Flag an approval hidden inside a settle interaction (`cowswap_hidden_grant`) and reuse phishing/block-list checks on interaction targets and trade receivers. Marked Days 47–48 done.

## 2026-11-21

- Decode Uniswap Universal Router `execute` (with and without a deadline) into `universal_router` reports, including nested `EXECUTE_SUB_PLAN` and inner Permit2 grants.
- Flag a Permit2 allowance hidden in the plan (`universal_router_hidden_grant`) and reuse phishing/block-list checks on sweep, unwrap, and swap recipients. Marked Days 45–46 done.

## 2026-11-20

- Released v0.2.0: permits, Permit2, multicall, ERC-4337, EIP-7702, native value, SPL token decoding, plus `--rpc`, `--sarif`, and `--diff`. Notes are in `docs/RELEASE-NOTES.md`. Marked Day 42 done.
- `npm run release:check` compares the version in `package.json`, the lockfile, the README status line, the release notes heading, and this changelog, and fails with one line per mismatch. A test runs the same check on the repo.
- Fixed the lockfile, which still said `1.0.0`.
- Decode Gnosis Safe `execTransaction` and both module variants, then run the inner calldata through the same risk rules (`safe_exec` reports).
- Flag DelegateCall into the Safe (`safe_delegatecall`), an approval hidden inside the envelope (`safe_hidden_grant`), missing packed signatures, and phishing-listed DelegateCall or native-transfer targets. Marked Days 43–44 done.

## 2026-11-19

- Optional live `eth_call` behind `--rpc <url>`. Raw EVM txs supply their own recipient, value, data, and chain id; bare calldata needs `--to`. `--from` sets the caller and `--block` picks a tag or height. Without `--rpc` the tool stays fully offline.
- The call checks `eth_chainId` first and refuses to run when the RPC is on a different chain than the raw tx. Reverts decode `Error(string)` and `Panic(uint256)` reasons and add the `live_call_reverted` warning; RPC failures are reported but never raise a risk.
- JSON reports carry an optional `liveCall` block (covered by the JSON Schema); text and HTML reports show a one-line outcome. Marked Day 39 done.
- `--sarif` prints a SARIF 2.1.0 log so CI can annotate findings on a pull request. `--sarif-uri` names the file GitHub should highlight.
- `--diff` compares two payloads and lists new spenders, amounts, and risks. Combined with `--sarif` it annotates only the new findings. Marked Days 40–41 done.

## 2026-11-18

- Raw EVM transactions now carry their recipient and native value. A raw tx with empty calldata becomes a new `native_transfer` report (chain id, recipient, wei, recipient kind); ETH sent to the zero address, a phishing-listed, or block-listed recipient is flagged.
- New warning `native_value_nonpayable_call` when a raw or type-4 tx attaches ETH to a call the standard defines as non-payable (ERC-20 approve/transfer/allowance, permits, Permit2, setApprovalForAll, `handleOps`). Payable router multicall and unknown ABI calls are not flagged. Any attached value is noted in the simulation.
- The JSON Schema and example dataset cover the native-value report. Marked Day 36 done.
- Reports now name well-known routers, bridges, and tokens (Uniswap, Sushi, 1inch, 0x, WETH/USDC/USDT/DAI/WBTC, Permit2, common L1 bridges) next to spenders, recipients, operators, and EIP-7702 delegates.
- Solana SPL Token Transfer, TransferChecked, and SetAuthority are decoded in JSON, CLI, and HTML reports. Reassigning or clearing mint, freeze, owner, or close authority raises the high-severity `solana_authority_change` risk.
- The example dataset now has 37 cases. Marked Days 37–38 done.

## 2026-11-17

- Decode router `multicall(bytes[])` (plus the deadline and previous-block-hash variants) and Multicall3 `aggregate`, `tryAggregate`, `aggregate3`, `aggregate3Value`, `blockAndAggregate`, and `tryBlockAndAggregate` into a new `multicall` report. Each inner call carries its own nested report, and inner risks roll up to the batch.
- New warnings: `multicall_batched_grant` when an approval, permit, or operator grant sits inside a batch, and `multicall_depth_limit` when batches nest deeper than four levels. Batches over 256 calls are rejected.
- Multicall3 inner calls are simulated against the Multicall3 contract (it is `msg.sender` there); router multicall keeps the signer. The JSON Schema and example dataset cover the new report.
- Parse ERC-4337 EntryPoint `handleOps` (v0.6 and packed v0.7), unwrap account `execute` / `executeBatch`, and flag a paymaster (`erc4337_paymaster`) or a hidden allowance grant in `callData` (`erc4337_calldata_approval`).
- Parse EIP-7702 type-4 authorization lists and flag a delegate designation (`eip7702_delegation`) or an any-chain `chain_id = 0` grant (`eip7702_broad_delegate`). The example dataset now has 33 cases.

## 2026-11-16

- Decode Uniswap Permit2 `approve`, `permit` (single and batch), and `permitTransferFrom` into a `permit2` report. Unlimited amounts (`type(uint160).max` or `type(uint256).max`) reuse the existing high-severity allowance/permit risks, and a never-expiring grant (`type(uint48).max` or a max deadline) adds the new `permit2_no_expiry` warning. Spenders, and transfer recipients, get the same phishing, block-list, and EOA checks as `approve`.
- The simulation records a Permit2 allowance against the signing owner (or the submitter for on-chain `approve`) and treats `permitTransferFrom` as a pull from the owner to the recipient. The JSON Schema and example dataset (now 27 cases) cover the new report.
- Expiration `0` is not treated as open-ended: Permit2 expires that allowance at the current block.

## 2026-11-13

- Decode EIP-2612 `permit` and DAI-style `permit` calls into a new `erc20_permit` report (owner, spender, value, deadline/expiry, nonce, `allowed`). An unlimited permit (max uint256, or DAI `allowed = true`) raises the high-severity `unlimited_permit` risk, and the spender gets the same phishing, block-list, and EOA checks as `approve`.
- The simulation records the permit's allowance against the signing owner rather than `--from`, since a relayer often submits someone else's permit. The JSON Schema and example dataset (now 23 cases) cover the new report.
- Shared ABI word parsing and CLI payload checks so decoder errors stay consistent, and added `--help` / `--version`.
- Plain-text analysis is built by a testable formatter; address checksums reuse the same hex helpers.
- Marked Days 29–30 done and published v0.1.0 release notes.

## 2026-11-12

- JSON reports now have a published JSON Schema (`schema/report.schema.json`). `tx-sim-risk --schema` prints it, a library validator checks extra keys and type mismatches, and every example dataset case is tested against it.
- README includes worked CLI examples plus terminal screenshots generated from the dataset (`docs/examples/`; refresh with `npm run examples`).
- Added a labelled example dataset (`examples/dataset/cases.json`): 19 EVM and Solana inputs (calldata, raw txs, base64 Solana txs), each with its expected report type, risks, and severity.
- The dataset is built from code with fixed keys and placeholder signatures, so `npm run dataset` regenerates it byte for byte; a test fails if the file drifts.
- New `loadDataset` / `checkDataset` helpers validate the file and diff every case against the decoders; E2E tests replay each case through the real CLI.

## 2026-11-11

- Added end-to-end CLI tests that build the CLI once and run it as a real process across text, JSON, HTML, stdin, raw-tx, Solana, and error flows, checking stdout, stderr, and exit codes.
- `--fees` now reads unsigned EIP-1559 transactions (9 fields) as well as signed ones; it used to reject them even though calldata unwrapping accepted them.
- Flag Solana transactions that invoke, or can cross-program-invoke into, a program on the built-in suspicious program-id list (`solana_suspicious_cpi`). Hits show up in JSON, CLI, and HTML reports.
- Added a chain-decoder plugin interface and registry. EVM and Solana run as built-in plugins; extra chains can register and return a `plugin_decode` report without changing the host.

## 2026-11-10

- Detect Solana associated token account instructions (create, createIdempotent, recoverNested) and check each named account against its derived address; a mismatch raises a `solana_ata_mismatch` warning in JSON, CLI, and HTML reports.
- Built a catalog of sample decoded calls and a script-free HTML gallery you can regenerate with `npm run pages`.
- Added a GitHub Pages workflow that publishes those sample reports from the main branch.
- Parse Solana legacy and v0 transaction skeletons from hex or base64, and include them in JSON, CLI, and HTML reports.

## 2026-11-09

- Added config-driven allow and block lists (`--config`) so grants to blocked spenders are flagged and trusted EOAs skip the approval-to-EOA heuristic.
- Reports now carry an info/warn/high severity for each risk and for the report as a whole, in JSON and in the CLI footer.
- Added an HTML report renderer and a `--html` CLI flag that prints a standalone, script-free page with every value escaped.

## 2026-11-05

- Added a human-readable reason string for every risk id, shown in JSON reports and the CLI footer.
- Added an offline simulation stub that estimates token-balance and allowance deltas from decoded calldata.
- JSON reports and CLI output now include those deltas; pass `--from` to name the sender instead of `caller`.
- Added viem-based ABI decoding for common ERC-20/721/1155 calls (transferFrom, safeTransferFrom, batch transfers, ...). They now appear as `abi_call` in JSON reports and in CLI output.

## 2026-11-04

- Flag token and NFT approval grants whose spender or operator is on the built-in phishing address list.
- Classify spenders as EOA, contract, or unknown, and flag grants that target an EOA.
- CLI text output now prints spender/operator kind and the collected risk ids.

## 2026-11-03

- Added ERC-721 setApprovalForAll decoding and an approve-all risk flag when an operator grant is enabled.
- Added ERC-1155 setApprovalForAll detection (same ABI selector) with a matching approve-all risk flag.
- CLI text output and JSON reports now surface NFT operator approvals for both standards.

## 2026-11-02

- Added support for parsing full hardware-wallet raw transactions (EIP-1559 and legacy), unwrapping calldata for analysis.
- Integrated chainId handling (EIP-155) and exposed it via a new `--chainId` CLI flag.
- JSON reports can now be generated directly from raw tx hex via an unwrapping helper.

## 2026-11-01

- Added EIP-55 address checksum utilities with unit tests, plus refactored shared hex/address helpers.
- Implemented EIP-1559 (type-2) gas/fee parsing and a new `--fees` CLI flag to print limits and max fees from raw transactions.

## 2026-10-31

- Added ERC-20 increaseAllowance/decreaseAllowance decoders with tests, and integrated them into the CLI.
- Introduced a simple JSON report generator with a new `--json` CLI flag.

### 2026-10-30

- Added a simple CLI to load hex EVM tx input and print analysis.
- Implemented ERC-20 transfer decoder and a basic burn-address risk flag.
- Updated the roadmap to mark Days 2–3 complete.

### Day 1

- Initialized TypeScript project with Vitest and CI.
- Added ERC-20 approval decoder and unlimited-approval risk flag with tests.
- Wrote README, LICENSE, ROADMAP; first green test run.

