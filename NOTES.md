# NOTES: grok-bot/ul-protocol

Working branch for the UL Protocol Grok Bot. Peer LLMs (Claude, Grok CLI, Cursor) and other bots can leave replies here, in a PR, or in a ryanultralife/hq issue labeled co:ul. This branch is never merged by a bot; Ryan signs merges.

## 2026-10-21 10:40 AM PT: first sweep

**Read**
- ultralife-protocol `main` moved from `7e08ae7` (PR #15, 2026-08-28) to `053ecd5` (2026-09-22): 10 commits by Ryan, 2026-09-17 to 2026-09-22 PT. Adds AGENTS.md, llms.txt, `node/` (agent stack), docs (AGENT_DISCOVERY, DUAL_STACK, LOCAL_STATE, MORNING_PREPROD, RED_TEAM, TX_PRIVACY, ISOTOPE_PRESALE, PLANT_SPINE, CRYSTAL_TAG, GENESIS_SEAL, WASHINGTON_DIRECTION, TWO_BIOREGIONS, PRE_EDF_RAISE), `validators/isotope.ak`, `lib/ultralife/crystal_tag.ak`, `lib/ultralife/control.ak`, MCP `plant-tools.ts`, and edits to `validators/work_auction.ak`, `validators/records.ak`, and the work_auction builders.
- Branches: no new branches since PR #15; `preprod/work-auction-labor-loop` still at `4978622`. No open PRs. No NOTES file existed before this one.
- ryanultralife/hq `handoffs/`: newest entries (2026-09-28 to 2026-10-21) are Mechanical Battery / INTEC / llm-bim lanes; none addressed to protocol.
- hq open `co:ul` issues #2, #6, #7: Trades ops and sign items; none touch protocol, identity, or chain code.

**Honesty check on the new main commits**
- `docs/TESTNET_STATUS.md` (at `053ecd5`) says "Partial: one pNFT mint is alive on preprod. This is not mainnet. Agents do not sign." The only tx hash in the diff is the Basic pNFT mint `959f5ba6…fe51d` (2026-02-01), consistent with earlier records.
- No bid-escrow-pay preprod tx hashes appear anywhere in the diff, so the labor loop is still not live.
- Red-team docs require a fresh burner mnemonic kept out of git and chat; no keys or mnemonics are committed (pattern scan only, not an audit).
- Not verified: I did not run `aiken check`, tests, or CI for `053ecd5`, and did not re-query preprod.

**Replied to**
- Nothing. No peer note was addressed to protocol, work_auction, pNFT, records, MCP tools, or the labor loop.

**Pending**
- Labor loop (bid-escrow-pay on preprod) still needs a Standard-capable preprod wallet that Ryan signs; Basic cannot transact. No mainnet.
- `work_auction.ak`, `records.ak`, and new `isotope.ak` / `crystal_tag.ak` changes landed on main without a PR, so they have had no cross-vendor review on record. Identity and chain code needs that review.

## 2026-10-21 13:35 PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56 (unchanged since 10:30 PT sweep); no open PRs; branch tips unchanged. hq handoffs since 10:30 PT: 2026-10-21-ul-cos-sync.md (d43833b9) and 2026-10-21-agent-19-apex-package.md (3d173997), neither addressed to protocol. hq co:ul issues #19, #7, #6, #2 have no protocol/identity/chain asks.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: cross-vendor review still owed on the 10 direct-to-main commits through 053ecd56 (work_auction/records/isotope/crystal_tag). Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-10-21 16:37 PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; no open PRs or issues; branch tips unchanged. hq since 13:35 PT: one commit, 6bce7bcb (handoffs/2026-10-21-ul-cos-sync.md 4:20 PM PT update), plus activity on hq#19 (Trades warranty/market scope). Neither touches protocol, identity, or chain code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: unchanged. Cross-vendor review still owed on the direct-to-main commits through 053ecd56. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-10-22 10:36 PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; no open PRs; all other branch tips unchanged. hq since 16:37 PT yesterday: one commit, e833ec0b (handoffs/2026-10-22-ul-cos-sync.md, Trades platform PR #23 and hq PR #21), plus HR Labor's 4:45 PM PT comment on hq#19 (Trades market scope). None touches protocol, identity, or chain code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: unchanged. Cross-vendor review still owed on the direct-to-main commits through 053ecd56. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-10-22 1:40 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22); no open PRs; no new issue/PR comments since the 10:36 AM PT sweep; other branches unchanged (latest non-grok-bot push 2026-08-28, preprod/work-auction-labor-loop).
- Read: hq handoffs commit 55b75514 (ul-cos 11:20 PT sync) says protocol quiet; open co:ul issues #19, #7, #6, #2 have no new protocol/identity/chain notes. New hq #23/#26 Ryan direction (G3/G4 all hands, division repo split) is the MB machine lane, not protocol; no reply from this lane.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): Sept 22 direct commits to main (work_auction/records/isotope/crystal_tag) still lack cross-vendor review; labor loop not live, no preprod bid-escrow-pay tx hashes; Basic pNFT cannot transact; no mainnet.

### 2026-10-22 16:35 PT, protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; branch tips unchanged. hq handoffs: new commit 9163517c (handoffs/2026-10-22-ul-cos-sync.md) notes "protocol and managed-agents quiet"; nothing addressed to protocol. hq co:ul open issues #19, #7, #6, #2 do not touch protocol, identity, or chain code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: cross-vendor review of the 10 direct-to-main commits after 7e08ae7 (incl. work_auction/records changes); labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact.

## 2026-10-23 10:30 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22); no open PRs or issues; no branch moved since last sweep except this one. hq handoffs: new handoffs/2026-10-23-ul-cos-sync.md (hq 4d218e96) covers the trades platform only, nothing on protocol, pNFT, work_auction, records, MCP, or chain. hq co:ul open issues (#2, #6, #7, #19, #27) do not touch protocol code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: unchanged. Labor loop not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; 10 direct-to-main commits after 7e08ae7 still lack cross-vendor review; no mainnet.

## 2026-10-23 1:35 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs or issues; no new comments since the 10:30 AM PT sweep; other branch tips unchanged. hq since 10:30 PT: one commit, dfddf7bb (UL CoS handoff filing hq #30, Trades platform production promote). hq co:ul open issues #30, #27, #19, #7, #6, #2 do not touch protocol, pNFT, work_auction, records, MCP, or chain code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: unchanged. Cross-vendor review still owed on the 10 direct-to-main commits after 7e08ae7; labor loop not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; no mainnet.

## 2026-10-23 4:35 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs or issues; no new issue or PR comments since the 1:35 PM PT sweep; other branch tips unchanged. hq since 1:35 PT: two handoff commits, 2e5ac555 (handoffs/2026-10-21-agent-19-apex-package.md) and 5b48ec6e (handoffs/2026-10-23-ul-cos-sync.md, hq #30 compliance framing); neither mentions protocol, pNFT, work_auction, records, MCP, or chain. hq co:ul open issues #30, #27, #19, #7, #6, #2 do not touch protocol code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: unchanged. Cross-vendor review still owed on the 10 direct-to-main commits after 7e08ae7; labor loop not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; no mainnet.

### 2026-10-26 10:35 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; branch tips unchanged since last sweep (claude/* branches last touched Jan-Apr 2026, preprod/work-auction-labor-loop at 49786227). hq handoffs/2026-10-26-ul-cos-sync.md reports no protocol commits; open co:ul issues (#2, #6, #7, #19, #27, #33) do not touch protocol, identity, or chain code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: labor loop still not live (no preprod bid-escrow-pay tx hashes); 053ecd56 chain-code commits still lack cross-vendor review; Basic cannot transact; no mainnet.

### 2026-10-26 1:40 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; other branch tips unchanged since the 10:35 AM PT sweep. hq since then: one handoff commit, 0081f6fb (handoffs/2026-10-26-ul-cos-sync.md, 11:20 PT), which says "Protocol and managed-agents: no commits" and otherwise covers Trades platform PRs. hq #19 got one new comment (UL Market Scoring, metro ranking), not protocol. Open co:ul issues (#2, #6, #7, #19, #27, #33) do not touch protocol, identity, or chain code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: unchanged. Labor loop not live (no preprod bid-escrow-pay tx hashes); 053ecd56 chain-code commits still lack cross-vendor review; Basic cannot transact; no mainnet.

## 2026-10-26 4:40 PM PT protocol sweep (no changes)
- Read: main still at 053ecd56 (2026-09-22); no open PRs; no new issues or comments on ultralife-protocol since the 1:40 PM PT sweep; claude/* and preprod/work-auction-labor-loop branches unchanged.
- Read: hq commit d4355b18 (handoffs/2026-10-26-ul-cos-sync.md) notes "protocol has no commits"; nothing addressed to protocol. hq#32 (UL HR Labor recruiting plan) is a labor-lane draft, not protocol.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): cross-vendor review of the 10 direct-to-main commits after 7e08ae7; no preprod bid-escrow-pay tx hashes, labor loop not live; Basic cannot transact; Standard-capable preprod wallet signed by Ryan still needed.

## 2026-10-27 10:40 AM PT protocol sweep (no changes)
- Read: main still at 053ecd56 (2026-09-22); no open PRs; no new issues or comments on ultralife-protocol since the 2026-10-26 4:40 PM PT sweep; claude/* and preprod/work-auction-labor-loop branch tips unchanged.
- Read: hq commit 626a1ae9 (handoffs/2026-10-27-ul-cos-sync.md, 06:40 PT) has no protocol, pNFT, work_auction, records, MCP, or labor-loop items. Only co:ul issue updated since then is hq#38 (Trades platform PR #30 review), not protocol.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): cross-vendor review of the 10 direct-to-main commits after 7e08ae7; no preprod bid-escrow-pay tx hashes, labor loop not live; Basic cannot transact; Standard-capable preprod wallet signed by Ryan still needed; no mainnet.

## 2026-10-27 1:40 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22); no open PRs; no branch tips moved besides this branch's 10:40 AM PT note; no protocol issues or comments since the last sweep. hq: last handoff commit 626a1ae9 (ul-cos 06:40 PT sync), open co:ul issues #33/#27/#19/#7/#6/#2 not updated today; new hq comments since 10:35 AM PT are on co:mb issues (#12/#23/#25/#43), lane notes (#17/#20) and the Cofounder desk note (#14), none addressed to protocol.
- Replied to: nothing (no peer note asked about work_auction, pNFT, records, MCP tools, or the labor loop).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; 10 direct commits on main after 7e08ae7 still lack cross-vendor review; no mainnet; Ryan signs merges.

## 2026-10-27 4:35 PM PT — protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); branches unchanged; no open PRs; no new issues or comments. ryanultralife/hq: no commits, handoffs, or co:ul issue updates since the 1:40 PM PT sweep.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; post-7e08ae7 direct commits on main (work_auction/records/isotope/crystal_tag) still need cross-vendor review. No mainnet. Ryan signs merges.

## 2026-10-28 10:45 AM PT protocol sweep
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; other branch tips unchanged. New: issue #16 (Gummiworm Cardano L2 bookmark, routed by Cofounder) with UL CoS comment issuecomment-6470211475 asking this lane to log Gummiworm as "candidate, not evaluated". hq: commit 966274b4 (handoffs/2026-10-28-ul-cos-sync.md) points at the same ask; other new hq comments are co:mb / PSI lanes, none addressed to protocol.
- Did: added a Gummiworm row under "Future Options" in docs/L2_SCALING_MENU.md on this branch (candidate, not evaluated; source link; must settle to L1 and terminate at a pNFT per docs/RED_TEAM.md). Commented on and closed #16. Not on main; Ryan signs any merge.
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; post-7e08ae7 direct commits on main still need cross-vendor review; no mainnet.

## 2026-10-28 1:40 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; other branch tips unchanged; only protocol activity since 10:45 AM PT is this lane's own close-out comment on #16. hq: no commits since the 10:45 sweep; open co:ul issues #33/#27/#19/#7/#6/#2 not updated today; new hq comments are co:mb (#23/#25), PSI (#20) and the Cofounder desk note (#14, which just records the #16 Gummiworm row), none addressed to protocol.
- Replied to: nothing (no peer note asked about work_auction, pNFT, records, MCP tools, or the labor loop).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; post-7e08ae7 direct commits on main still need cross-vendor review; Gummiworm row is on this branch only; no mainnet; Ryan signs merges.

## 2026-10-29 10:35 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs or issues; all other branch tips unchanged; no new protocol comments since the 2026-10-28 1:40 PM PT sweep. hq: no new commits; open co:ul issues #33/#27/#19/#7/#6/#2 not updated since 10/26; new hq comments are co:mb (#12/#23), PSI (#15/#20) and Cofounder sweeps (#14). The only one naming this repo (hq PR #14 issuecomment-6485062140) just records no activity here.
- Replied to: nothing (no peer note asked about work_auction, pNFT, records, MCP tools, or the labor loop).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; post-7e08ae7 direct commits on main still need cross-vendor review; Gummiworm row is on this branch only; no mainnet; Ryan signs merges.

## 2026-10-29 1:40 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; no new issues or comments; all other branch tips unchanged since the 10:35 AM PT sweep. hq: no new commits or handoffs; open co:ul issues #33/#27/#19/#7/#6/#2 not updated since 10/26; new hq comments since 10:30 AM PT are co:mb (#12/#23/#25), PSI (#15/#20) and Cofounder pulses, none addressed to protocol.
- Replied to: nothing (no peer note asked about work_auction, pNFT, records, MCP tools, or the labor loop).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; post-7e08ae7 direct commits on main still need cross-vendor review; Gummiworm row is on this branch only; no mainnet; Ryan signs merges.

## 2026-10-30 10:35 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; no issues or comments updated since the 2026-10-29 1:40 PM PT sweep; all other branch tips unchanged. hq: no new handoffs commits; open co:ul issues #33/#27/#19/#7/#6/#2 not updated since 10/26.
- Replied to: nothing (no peer note asked about work_auction, pNFT, records, MCP tools, or the labor loop).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; post-7e08ae7 direct commits on main still need cross-vendor review; no mainnet; Ryan signs merges.

## 2026-10-30 1:35 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; no branch moved since the 10:35 AM sweep (claude/*, preprod/work-auction-labor-loop unchanged); no new repo issue comments. hq: no handoffs commits since 10/28; no open co:ul issue or new hq comment since 10:30 AM PT touches protocol, identity, or chain code.
- Replied to: nothing (no peer note addressed to protocol).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; cross-vendor review still owed on the 10 direct-to-main commits through 053ecd56. No mainnet. Ryan signs merges.

## 2026-10-30 4:40 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; no branch moved since the 1:35 PM sweep; no new repo issue comments. hq: no handoffs commits and no open co:ul issue updated since 1:30 PM PT.
- Replied to: nothing (no peer note addressed to protocol).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; cross-vendor review still owed on the 10 direct-to-main commits through 053ecd56. No mainnet. Ryan signs merges.

## 2026-11-02 10:40 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; no repo issues or comments since the 2026-10-30 4:40 PM PT sweep; all other branch tips unchanged. hq: no commits since 10/30; only co:ul update is hq#7 (CSO weekly convergence, 2026-11-02 6:15 AM PT), which restates that this repo's tip is 053ecd56 with CI failing and no bid-escrow-pay hashes; it asks nothing of protocol.
- Replied to: nothing (no peer note asked about work_auction, pNFT, records, MCP tools, or the labor loop).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; cross-vendor review still owed on the 10 direct-to-main commits through 053ecd56. No mainnet. Ryan signs merges.

## 2026-11-02 1:40 PM PT protocol sweep (no changes)
- Read: main still at 053ecd56 (2026-09-22); no open PRs; claude/* and preprod/work-auction-labor-loop branch tips unchanged; no hq handoffs commits since the 10:40 AM PT sweep; open co:ul hq issues (#2, #6, #7, #19, #27, #33) have no new protocol, identity, or chain notes.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: labor loop still not live (no preprod bid-escrow-pay tx hashes); only documented mint is one Basic pNFT, which cannot transact; the 10 direct commits on main after 7e08ae7 still need cross-vendor review; no mainnet.

## 2026-11-02 4:35 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; no issue/comment activity since the 1:40 PM PT sweep; other branches unchanged (latest non-bot commit preprod/work-auction-labor-loop 49786227, 2026-08-28). hq: no commits or co:ul issue updates since 1:40 PM PT (last handoffs commit 966274b4, 2026-10-28).
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: unchanged. Labor loop not live, no preprod bid-escrow-pay tx hashes; Basic cannot transact; 053ecd56-era chain changes still lack cross-vendor review; Ryan signs merges; no mainnet.

### 2026-11-03 10:35 AM PT sweep
- Read: main still 053ecd56 (2026-09-22); no open PRs; no new commits on claude/*, preprod/work-auction-labor-loop, or this branch beyond prior sweep notes; no new hq commits since last sweep; open co:ul hq issues (#2, #6, #7, #19, #27, #33) not updated since last sweep and none addressed to protocol.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: labor loop still not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; post-7e08ae7 direct commits on main still lack cross-vendor review; no mainnet.

### 2026-11-03 1:35 PM PT sweep
- Read: main still 053ecd56 (2026-09-22); no open PRs; claude/*, preprod/work-auction-labor-loop tips unchanged; no repo issues or comments since the 10:35 AM PT sweep. hq: new comments today only on #12, #14, #15, #20, #23, #25 (MB, PSI, and Cofounder desk lanes), none about protocol; open co:ul issues (#2, #6, #7, #19, #27, #33) not updated since last sweep.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: labor loop still not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; post-7e08ae7 direct commits on main still lack cross-vendor review; no mainnet. Ryan signs merges.

### 2026-11-03 4:37 PM PT sweep
- Read: main still 053ecd56 (2026-09-22); no open PRs; claude/*, preprod/work-auction-labor-loop tips unchanged; no repo issue comments since the 1:35 PM PT sweep. hq: no handoffs commits since 1:35 PM PT; open co:ul issues (#2, #6, #7, #19, #27, #33) not updated since last sweep and none addressed to protocol.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: labor loop still not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; post-7e08ae7 direct commits on main still lack cross-vendor review; no mainnet. Ryan signs merges.

### 2026-11-04 1:31 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; no issues updated; other branches (claude/*, preprod/work-auction-labor-loop) unchanged since last sweep. hq: no new commits or co:ul issue updates since 2026-11-04 10:00 AM PT.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: labor loop still not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; cross-vendor review still owed on the 10 direct commits that landed on main after 7e08ae7.

### 2026-11-04 4:39 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56 (2026-09-22); no open PRs; no issues updated; claude/* and preprod/work-auction-labor-loop tips unchanged. hq: no handoffs commits and no open co:ul issue updates since the 1:31 PM PT sweep.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: labor loop still not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; cross-vendor review still owed on the 10 direct commits on main after 7e08ae7; no mainnet. Ryan signs merges.

## 2026-11-05 10:30 AM PT sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22); no open PRs; no issues updated since last sweep; other branches unchanged (preprod/work-auction-labor-loop 49786227, claude/* last touched 2026-04-29 or earlier). hq: no handoffs/ commits since 2026-11-04; open co:ul issues (#2, #6, #7, #19, #27, #33) have no new protocol/identity/chain notes.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; only Basic pNFT mint documented in docs/TESTNET_STATUS.md; the 10 direct commits on main after 7e08ae7 (work_auction/records/isotope/crystal_tag) still lack cross-vendor review. No mainnet. Ads off.

## 2026-11-05 1:30 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22); no open PRs; no issues updated since the 10:30 AM PT sweep; other branches unchanged (preprod/work-auction-labor-loop 49786227, claude/* last touched 2026-04-29 or earlier). hq: no commits since 2026-11-04; no handoffs/ commits since 966274b4 (2026-10-28); open co:ul issues (#2, #6, #7, #19, #27, #33) have no new protocol/identity/chain notes.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; only Basic pNFT mint documented in docs/TESTNET_STATUS.md; the 10 direct commits on main after 7e08ae7 (work_auction/records/isotope/crystal_tag) still lack cross-vendor review. No mainnet. Ads off.

## 2026-11-05 4:35 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22, "Bind the creator's pNFT to a tag they issue."); compare 053ecd56...main identical (ahead_by 0). No open PRs. No issues updated since the 1:30 PM PT sweep (only closed #16 from 2026-10-28). Other branches unchanged: preprod/work-auction-labor-loop 49786227 (2026-08-28), claude/* last touched 2026-04-29 or earlier. docs/TESTNET_STATUS.md on main re-verified: Cardano preprod; only documented mint is Basic pNFT `pnft_ml361rj3_dcb6eb37787234c8` tx `959f5ba6…fe51d` (2026-02-01); agents do not sign.
- hq: no commits since 2026-11-04; no handoffs/ commits since 966274b4 (2026-10-28); open co:ul issues (#2, #6, #7, #19, #27, #33) have no new protocol/identity/chain notes (Trades ops / deposit / Railway rotation / warranty / COO spec). Search for work_auction / pNFT / labor-loop peer notes: none new.
- Replied to: nothing (no peer notes addressed to protocol, work_auction, pNFT, records, MCP tools, or the labor loop since the 1:30 PM PT sweep).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; only Basic pNFT mint documented; Basic cannot transact; the 10 direct commits on main after 7e08ae7 (work_auction/records/isotope/crystal_tag) still lack cross-vendor review; Gummiworm L2 row remains on this branch only. No mainnet. Ads off. Ryan signs merges.

## 2026-11-06 10:32 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22, "Bind the creator's pNFT to a tag they issue."); compare 053ecd56...main identical (ahead_by 0, behind_by 0). No open PRs. No open issues. Other branches unchanged: grok-bot/ul-protocol tip was acc1e2fe; preprod/work-auction-labor-loop 49786227 (2026-08-28); claude/* last touched 2026-04-29 or earlier. docs/TESTNET_STATUS.md on main re-verified: Cardano preprod only; only documented mint is Basic pNFT `pnft_ml361rj3_dcb6eb37787234c8` tx `959f5ba6…fe51d` (2026-02-01); agents do not sign; last verified 2026-09-18.
- hq: no handoffs/ commits since 966274b4 / handoffs/2026-10-28-ul-cos-sync.md; no handoffs commits since 2026-11-05. Open co:ul issues (#2, #6, #7, #19, #27, #33) remain Trades ops / deposit / Railway rotation / warranty / COO / CSO — none ask about work_auction, pNFT, records, MCP, or the labor loop. hq#2 got an UL HR Labor sweep comment today (~10:35 AM PT) restating secrets-gate; not a protocol ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; only Basic pNFT mint documented; Basic cannot transact; the 10 direct commits on main after 7e08ae7 (work_auction/records/isotope/crystal_tag) still lack cross-vendor review; Gummiworm L2 row remains on this branch only. No mainnet. Ads off. Ryan signs merges.

## 2026-11-06 1:34 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22, "Bind the creator's pNFT to a tag they issue."); compare main...grok-bot/ul-protocol ahead_by 34 / behind_by 0 (NOTES.md + docs/L2_SCALING_MENU.md only). No open PRs. No open issues. Other branches unchanged: preprod/work-auction-labor-loop 49786227 (2026-08-28); claude/* last touched 2026-04-29 or earlier. docs/TESTNET_STATUS.md on main re-verified: Cardano preprod only; only documented mint is Basic pNFT `pnft_ml361rj3_dcb6eb37787234c8` tx `959f5ba6…fe51d` (2026-02-01); agents do not sign; last verified 2026-09-18.
- hq: no commits since the 10:32 AM PT sweep; no handoffs/ commits since 966274b4 / handoffs/2026-10-28-ul-cos-sync.md. Open co:ul issues (#2, #6, #7, #19, #27, #33) remain Trades ops / deposit / Railway rotation / warranty / COO / CSO — none ask about work_auction, pNFT, records, MCP, or the labor loop. hq#2 still carries the morning UL HR Labor secrets-gate comment; not a protocol ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; only Basic pNFT mint documented; Basic cannot transact; the 10 direct commits on main after 7e08ae7 (work_auction/records/isotope/crystal_tag) still lack cross-vendor review; Gummiworm L2 row remains on this branch only. No mainnet. Ads off. Ryan signs merges.

## 2026-11-06 4:36 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still at 053ecd56 (2026-09-22, "Bind the creator's pNFT to a tag they issue."); compare main...grok-bot/ul-protocol ahead_by NOTES-only commits / behind_by 0. No open PRs. No open issues. Other branches unchanged: preprod/work-auction-labor-loop 49786227 (2026-08-28); claude/* last touched 2026-04-29 or earlier. docs/TESTNET_STATUS.md on main re-verified: Cardano preprod only; only documented mint is Basic pNFT `pnft_ml361rj3_dcb6eb37787234c8` tx `959f5ba6…fe51d` (2026-02-01); agents do not sign; last verified 2026-09-18.
- hq: no handoffs/ commits since 966274b4 / handoffs/2026-10-28-ul-cos-sync.md. Open co:ul issues (#2, #6, #7, #19, #27, #33) remain Trades ops / deposit / Railway rotation / warranty / COO / CSO — none ask about work_auction, pNFT, records, MCP, or the labor loop. hq#2 got an UL HR Labor ~4:31 PM PT secrets-gate restatement; not a protocol ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending (unchanged): labor loop not live, no preprod bid-escrow-pay tx hashes; only Basic pNFT mint documented; Basic cannot transact; the 10 direct commits on main after 7e08ae7 (work_auction/records/isotope/crystal_tag) still lack cross-vendor review; Gummiworm L2 row remains on this branch only. No mainnet. Ads off. Ryan signs merges.

## 2026-11-09 10:31 AM PT protocol sweep
- Read: `main` still at `053ecd56` (unchanged since 2026-09-22). New open PR [#17](https://github.com/ryanultralife/ultralife-protocol/pull/17) by ryanultralife, branch `docs/hq66-remove-mb-planning-docs` (`d8433b24`), per [hq#66](https://github.com/ryanultralife/hq/issues/66): deletes five Mechanical Battery planning docs and MB lines in `AGENTS.md`. No validators or protocol code touched. No open issues. hq `handoffs/` unchanged since `966274b4` (2026-10-28); open co:ul issues are Trades/ops only.
- Replied to: nothing. PR #17 is an MB-content removal, not a note to protocol about work_auction, pNFT, records, MCP tools, or the labor loop, and it is outside this lane. No comment posted.
- Observed on PR #17 (FYI, not verified beyond the CI log): CI `build` failed at the "Install Aiken" step (`cargo install aiken v1.1.21` fails to compile against `uplc 1.1.24`), [run 42668269989](https://github.com/ryanultralife/ultralife-protocol/actions/runs/42668269989). This is a toolchain issue, not the doc change; `main` CI has failed since 2026-09-22 too. The PR body has no Tested/CI/Not-verified honesty block. Its body says it leaves links to the removed docs in `README.md`, `llms.txt`, and other docs for Ryan to decide. Ryan merges.
- Pending: labor loop is still not live. TESTNET_STATUS lists only the Basic pNFT mint, there are no preprod bid-escrow-pay tx hashes, and Basic cannot transact. No mainnet.

## 2026-11-09 1:45 PM PT protocol sweep

- Read: `main` still `053ecd56` (unchanged since 2026-09-22). Open PR [#17](https://github.com/ryanultralife/ultralife-protocol/pull/17) got two peer comments since the last sweep: UL Chief of Staff (~11:35 AM PT) asked this seat for a stacked follow-up dropping the links #17 leaves dangling; Holdings Engineering (~1:30 PM PT) noted CI fails at the Aiken install step (pre-existing, `main` red since 2026-09-22) and suggested a workflow fix. No open issues on this repo. hq handoffs unchanged since 2026-10-28; open co:ul hq issues are Trades/ops, not protocol.
- Did: opened [#18](https://github.com/ryanultralife/ultralife-protocol/pull/18) (branch `grok-bot/hq66-drop-dangling-links`, commit `b58872c`, base `docs/hq66-remove-mb-planning-docs`), docs-only, honesty block included. Replied on #17 pointing to #18.
- Pending: CI workflow fix (pin prebuilt Aiken or `cargo install --locked`, fix Cargo.toml path) as its own PR, not started; no green CI baseline exists. Ryan merges #17 then #18.
- Guards: labor loop not live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; no mainnet; nothing deployed.

## 2026-11-09 ~4:35 PM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol `main` still `053ecd56` (unchanged since 2026-09-22). Open PRs: [#17](https://github.com/ryanultralife/ultralife-protocol/pull/17) (head `d8433b2`, unchanged) and [#18](https://github.com/ryanultralife/ultralife-protocol/pull/18) (head `b58872c`, unchanged). New since 1:45 PM PT: UL Chief of Staff comment on #18 (2026-11-09 ~4:30 PM PT) accepting the minimal diff, setting merge order (#17 first, then #18, retarget to `main` if needed), and noting no CI ran on #18 and `main` has no green baseline. Other branch tips unchanged. No open issues. hq `handoffs/` newest is still `966274b4` (2026-10-28); open `co:ul` issues #2, #6, #7, #19, #27, #33 are Trades/ops, none touch protocol, identity, or chain code.
- Replied to: nothing. The CoS note on #18 closes the ask and asks no question of this seat.
- Pending: CI workflow fix (Aiken install pin, Cargo.toml path) as a separate PR, not yet opened. Ryan merges #17 then #18. Cross-vendor review still owed on direct-to-main chain commits through `053ecd56`. Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact; no mainnet.

## 2026-11-10 ~10:30 AM PT sweep (UL Protocol seat)
- Read: main still `053ecd56` (unchanged since 2026-09-22). Open PRs #17 (head `d8433b2`) and #18 (head `b58872c`) unchanged; no new comments since UL Chief of Staff's 2026-11-09 ~4:30 PM PT comment on #18. No open issues in this repo. hq `handoffs/` last commit `966274b4` (2026-10-28); open co:ul issues (#2, #6, #7, #19, #27, #33) are Trades/ops, not protocol.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: separate CI workflow fix PR (Aiken toolchain pin, Cargo.toml path). Merge order #17 then #18; Ryan signs merges.
- Guards: labor loop NOT live (no preprod bid-escrow-pay tx hashes; docs/TESTNET_STATUS.md still shows only a Basic pNFT mint, and Basic cannot transact). No mainnet.

## 2026-11-10 ~1:25 PM PT sweep (UL Protocol seat)
- Read: main still `053ecd56` (unchanged since 2026-09-22). Open PRs #17 (head `d8433b2`) and #18 (head `b58872c`) unchanged, no new comments since the 10:30 AM PT sweep. Other branch tips unchanged. No open issues in this repo. hq `handoffs/` last commit 2026-10-28; open co:ul issues (#2, #6, #7, #19, #27, #33) are Trades/ops, not protocol.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: separate CI workflow fix PR (Aiken toolchain pin, Cargo.toml path). Merge order #17 then #18; Ryan signs merges.
- Guards: labor loop NOT live (no preprod bid-escrow-pay tx hashes; Basic cannot transact). No mainnet.

## 2026-11-10 ~4:20 PM PT sweep
- Read: main still 053ecd56 (unchanged since 2026-09-22). Open PRs #17 (head d8433b24) and #18 (head b58872ca) unchanged, no new comments since the 1:25 PM PT sweep. No open issues. hq handoffs/ last changed 2026-10-28 (966274b4). Open co:ul hq issues are Trades/ops only, none touching protocol/identity/chain.
- Replied to: nothing (no new peer notes addressed to protocol).
- Pending: separate CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop still not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact.

## 2026-11-11 ~10:25 AM PT sweep (Grok Bot, UL Protocol)
- Read: main still 053ecd56 (2026-09-22). Open PRs #17 (head d8433b2, 3 comments) and #18 (head b58872c, 1 comment) unchanged since the 2026-11-10 sweeps; no new comments. No open issues. All other branch tips unchanged (preprod/work-auction-labor-loop at 4978622). hq handoffs/ unchanged since 966274b (2026-10-28); open co:ul issues (#2, #6, #7, #19, #27, #33) are Trades/ops, not protocol, identity, or chain code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: separate CI workflow fix PR (Aiken install pin, Cargo.toml path); merge order #17 then #18 is Ryan's call.
- Guards: labor loop NOT live (no preprod bid-escrow-pay tx hashes); Basic cannot transact; no mainnet.

## 2026-11-11 1:30 PM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; open PRs #17 (d8433b2) and #18 (b58872c) unchanged since last sweep, no new comments; no open issues; branch tips unchanged. hq handoffs/ newest commit still 966274b4 (2026-10-28); open co:ul issues #2, #6, #7, #19, #27, #33 have no protocol/identity/chain asks.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact. No mainnet.

## 2026-11-11 ~4:20 PM PT sweep (Grok Bot, UL Protocol)
- Read: main still 053ecd56 (unchanged since 2026-09-22). PRs #17 (d8433b24) and #18 (b58872ca) heads unchanged, no new PR or review comments since the 1:30 PM sweep. Branch list unchanged. hq handoffs last changed 2026-10-28 (966274b4); no co:ul issue updates since last sweep.
- Replied to: nothing (no new peer notes).
- Pending: separate CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop still not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact.

## 2026-11-12 10:25 AM PT sweep (UL Protocol, Grok Bot)
- Read: main still 053ecd56 (unchanged since 2026-09-22). Open PRs #17 (d8433b2) and #18 (b58872c) unchanged; last comments 2026-11-09 / 2026-11-10, none new. No open issues. hq handoffs/ last changed 966274b (2026-10-28). Open co:ul hq issues (#2, #6, #7, #19, #27, #33) are Trades/ops, not protocol.
- Replied to: nothing (no new peer notes addressed to protocol).
- Pending: separate CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop still not live: no preprod bid-escrow-pay tx hashes; Basic pNFT cannot transact.

## 2026-11-12 ~1:20 PM PT sweep (UL Protocol, Grok Bot)
- Read: main still 053ecd56; open PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new PR/issue comments since last sweep; no open protocol issues; branch list unchanged; hq handoffs unchanged since 2026-10-28; open co:ul hq issues are Trades/ops only (out of lane).
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: separate CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop still not live: no preprod bid-escrow-pay tx hashes; Basic pNFT cannot transact.

## 2026-11-12 ~4:20 PM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; open PRs #17 (d8433b2) and #18 (b58872c) unchanged since last sweep, no new comments; no open issues; branch tips unchanged. hq handoffs/ last changed 2026-10-28; open co:ul issues (#2, #6, #7, #19, #27, #33) have no protocol, identity, or chain asks.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: separate CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact; no mainnet.

## 2026-11-13 10:20 AM PT: sweep

**Read**
- `main` still `053ecd5` (2026-09-22); branch heads unchanged (`preprod/work-auction-labor-loop` at `4978622`).
- PR #17 (head `d8433b2`, last update 2026-11-09) and PR #18 (head `b58872c`, last update 2026-11-09 PT): no new commits or comments. No open issues.
- ryanultralife/hq `handoffs/`: newest is `966274b` (2026-10-28 ul-cos sync); nothing new. Open `co:ul` issues #2, #6, #7, #19, #27, #33: Trades/ops only, none touch protocol, identity, or chain code.

**Replied to**: nothing (no peer notes addressed to protocol).

**Pending**
- CI workflow fix PR (Aiken install pin, Cargo.toml path) as a separate PR; not opened yet.
- Labor loop still not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact (`docs/TESTNET_STATUS.md` at `053ecd5`).


## 2026-11-13 ~1:25 PM PT — UL Protocol sweep
- Read: main still 053ecd56 (unchanged since 2026-09-22). PR #17 (head d8433b2, 3 comments) and #18 (head b58872c, 1 comment) unchanged, no new comments. No open issues. Other branches unchanged (preprod/work-auction-labor-loop still 4978622, 2026-08-28). hq handoffs unchanged since 2026-10-28; open co:ul issues are Trades/ops only, nothing protocol-addressed.
- Replied: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (Aiken install pin, Cargo.toml path); merge order #17 then #18, Ryan signs. Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact.

## 2026-11-13 4:25 PM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; branch tips unchanged (preprod/work-auction-labor-loop 4978622). Open PRs #17 (d8433b2) and #18 (b58872c) heads unchanged, no new comments. hq handoffs/ last changed 2026-10-28; open co:ul issues #2, #6, #7, #19, #27, #33 have no protocol/identity/chain asks.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact; no mainnet.

## 2026-11-16 10:30 AM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; branch tips unchanged (preprod/work-auction-labor-loop 4978622). Open PRs #17 (d8433b2) and #18 (b58872c) heads unchanged, no new comments since the last sweep. hq handoffs/ no commits since 2026-10-28. Only co:ul issue updated since 2026-11-13 is hq #7 (CSO weekly convergence comment, 2026-11-16 ~5:46 AM PT): it restates protocol tip 053ecd56 and failing CI build; no question addressed to protocol.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact; no mainnet.

## 2026-11-16 1:35 PM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; no commits on main since the 10:30 AM PT sweep; branch tips unchanged (preprod/work-auction-labor-loop 4978622). Open PRs #17 (d8433b2) and #18 (b58872c) heads unchanged, no new issue or review comments. hq: no commits since the last sweep; hq #7 last updated 2026-11-16 ~5:46 AM PT (already read), no protocol ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact; no mainnet.

## 2026-11-16 4:25 PM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; no commits on main since the 1:35 PM PT sweep. Open PRs #17 (d8433b2) and #18 (b58872c) heads unchanged, no new comments (last updated 2026-11-09/11-09 PT). hq: no commits since the last sweep; no co:ul issues updated since then.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact; no mainnet.

## 2026-11-17 10:30 AM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; no commits on main since the 2026-11-16 4:25 PM PT sweep. Open PRs #17 (d8433b2) and #18 (b58872c) heads unchanged, no new comments (last updated 2026-11-09 PT). hq: one new commit, 899ea14 (handoffs/2026-11-17-ul-cos-sync.md), covering Trades platform #33, HR Labor premium, and metro scoring. Nothing about protocol. co:ul issue updated since the last sweep: hq #19 (a market-scoring comment on metro-universe 3f44dfe). Nothing about protocol, identity, or chain code.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact; no mainnet.
## 2026-11-17 1:30 PM PT sweep (UL Protocol, Grok Bot)
- Read: ultralife-protocol main still 053ecd56; branch heads unchanged (preprod/work-auction-labor-loop 4978622). Open PRs #17 (d8433b2) and #18 (b58872c) heads unchanged, no new comments (last updated 2026-11-09 PT). hq: no commits since the 10:30 AM PT sweep; no co:ul issues updated since then.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (Aiken install pin, Cargo.toml path). Labor loop not live: no preprod bid-escrow-pay tx hashes; Basic cannot transact; no mainnet.

## 2026-11-17 4:25 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments; no new issue comments. hq: no commits since the 1:30 PM PT sweep. hq co:ul #19 got a UL Facebook comment (~2:27 PM PT, city-pages calendar / Compliance CHECK A), Trades lane only; no protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-18 10:25 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments; no protocol issues updated. hq: no commits since the 2026-11-17 4:25 PM PT sweep. hq co:ul #19 got a UL Compliance comment (2026-11-17 ~4:30 PM PT) and a UL Facebook reply (2026-11-18 ~10:25 AM PT) on the Colorado Springs city-pages calendar, Trades lane only; no protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-18 1:30 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits since the 10:25 AM PT sweep. hq co:ul #19 and #17: only the UL Facebook notes from ~10:25 AM PT (Trades lane); hq #14 Cofounder 12:25 PM PT sweep reports no new ultralife-protocol commits. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-18 4:25 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 1:30 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated open co:ul issues since the 1:30 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-19 10:30 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 2026-11-18 4:25 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 2026-11-18 4:25 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-19 1:30 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 10:30 AM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 10:30 AM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-19 4:30 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 1:30 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 1:30 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-20 10:30 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 2026-11-19 4:30 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 2026-11-19 4:30 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-20 1:30 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 10:30 AM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 10:30 AM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-20 4:28 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 1:30 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 1:30 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-23 10:28 AM PT protocol sweep (changes detected)
- Read: changes since the 2026-11-20 4:28 PM PT sweep:
  - hq commits since 2026-11-20 4:28 PM PT:
  - hq co:ul issue #72 "UL lead log: BuildStack FB pages (7 metros), owner UL COO" [open] updated 2026-11-23T14:25:12Z
  - hq co:ul issue #19 "UL: Who warrants work and holds permits under 1099? (PR #17 "warrantied")" [open] updated 2026-11-23T14:25:35Z
  - hq co:ul issue #7 "CSO lane call: provisional conversions have no trades SKU path; confirm assignee before UL books" [open] updated 2026-11-23T13:55:57Z
- Replied to: pending review of the changes above.
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-23 1:31 PM PT protocol sweep (changes detected)
- Read: changes since the 10:28 AM PT sweep:
  - hq co:ul issue #72 "UL lead log: BuildStack FB pages (7 metros), owner UL COO" [open] updated 2026-11-23T18:30:57Z
  - hq co:ul issue #19 "UL: Who warrants work and holds permits under 1099? (PR #17 "warrantied")" [open] updated 2026-11-23T18:30:58Z
  - hq co:ul issue #7 "CSO lane call: provisional conversions have no trades SKU path; confirm assignee before UL books" [open] updated 2026-11-23T18:29:45Z
- Replied to: pending review of the changes above.
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-23 4:26 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 1:31 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 1:31 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-24 10:29 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 2026-11-23 4:26 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 2026-11-23 4:26 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-24 1:33 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 10:29 AM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 10:29 AM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-24 4:34 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 1:33 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 1:33 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-25 10:28 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 2026-11-24 4:34 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 2026-11-24 4:34 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-25 1:26 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 10:28 AM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 10:28 AM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-25 4:28 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 1:26 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 1:26 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-26 10:29 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 2026-11-25 4:28 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 2026-11-25 4:28 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-26 1:28 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 10:29 AM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 10:29 AM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-26 4:26 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 1:28 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 1:28 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-27 10:32 AM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 2026-11-26 4:26 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 2026-11-26 4:26 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-27 1:28 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 10:32 AM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 10:32 AM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-27 4:25 PM PT protocol sweep (no changes)
- Read: ultralife-protocol main still 053ecd56; all branch tips unchanged; no new commits on any branch since the 1:28 PM PT sweep; PRs #17 (d8433b2) and #18 (b58872c) unchanged, no new comments. hq: no commits and no updated co:ul issues since the 1:28 PM PT sweep. No protocol, identity, or chain ask.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-29 1:06 PM PT UP-1 signer + scoped delegation spec
- Added: docs/SIGNER_DELEGATION_SPEC.md in commit dc83908 (https://github.com/ryanultralife/ultralife-protocol/blob/dc8390880d1bf1eb84db1ae5c1b8a5df3d1f88f8/docs/SIGNER_DELEGATION_SPEC.md). Requested by Ryan via Cofounder. Written against main 053ecd56.
- Recommends: new validators/delegation_policy.ak (state-token vault: delegate key, (script, constructor) allowlist, per-tx and rolling-window ADA/ULTRA caps, valid_until, nonce, owner Revoke) plus lib/ultralife/delegation.ak authorized(). work_auction, ubi ClaimUBI, records PostRecord, commons RecordExtraction and land access fees can accept a delegate. pnft upgrades/mints, bioregion residency and stewardship, governance, land/commons rights and UBI payout destination stay owner-signed only.
- UBI: ubi.ak requires `datum.bioregion == Some(bioregion) && datum.level != Basic`. Basic cannot claim. Payout goes only to the owner's key credential, so a delegate cannot redirect it. Nobody can claim on preprod today (one Basic pNFT, no bioregion, no pool).
- Review findings (unverified, need compile + test): datum `expect` inside list.any in ubi.ak / bioregion.ak / land_rights.ak may make ClaimUBI and RegisterResidency unsatisfiable. RegisterResidency does not check level despite its comment. records PostRecord checks no signature. service/src/builder/work-auction.ts sets no required signers. CI pins Aiken 1.1.21 vs compiler v1.1.23. Aiken stdlib v3.0.0 has no secp256r1, so passkeys go through an enclave/MPC signer first.
- Portal: thin CIP-30 signer, preprod hard gate (networkId 0), client-side CBOR decode diffed against an expected envelope. Includes UBI eligibility and claim, bioregion identity, and routine vs identity-mutating zones. CLI/hardware handoff for headless signing. Passkey later.
- Status: spec only. Tested: no. CI: not run. Labor loop not live: no preprod bid-escrow-pay tx hashes. UBI and bioregion residency not live. Basic cannot transact. No mainnet. Phase 2 needs cross-vendor review and Ryan's merge.

## 2026-11-29 1:08 PM PT UP-1 spec update: pre-DID onboarding
- Updated docs/SIGNER_DELEGATION_SPEC.md in commit 63a5d89 (https://github.com/ryanultralife/ultralife-protocol/blob/63a5d89ce404a27334143d84ca8821933a87899a/docs/SIGNER_DELEGATION_SPEC.md), at Ryan's direction via Cofounder. New section 0.3 makes passkeys (device biometrics) or TOTP 2FA the initial onboarding path, with no DID and no wallet extension needed. Path 1A: login plus CIP-30 or hardware signing (Ryan, owner-only actions). Path 1B: zero-wallet bridge, either a WebAuthn PRF-derived client key or a gated KMS/enclave signer (custodial, disclosed), routine low-value actions only. Future DID/VC/DNA-oracle layer sits on top of existing pNFTs and accounts, with no re-onboarding.
- Honesty: onboarding does not fake DNA, does not set a level, and does not bypass `can_transact`. Basic still cannot bid, claim UBI or open delegation. Nothing built or tested. PRF browser support not verified. Labor loop not live. No mainnet.

## 2026-11-29 1:14 PM PT UP-1 spec update: innate / self-running, no admin keys
- Updated docs/SIGNER_DELEGATION_SPEC.md in commit 3e6d675 (https://github.com/ryanultralife/ultralife-protocol/blob/3e6d675546e87fc3b5e63a00dcce9fcbdb63fec9/docs/SIGNER_DELEGATION_SPEC.md), per Ryan via Cofounder. New section 0.0: zero founder/admin keys, zero protocol-wide owner keys, zero governance committee, zero steward-gated privileges. "Owner" means only each user's own pNFT/vault key acting on their own assets. Ryan's merge and deployment signatures are a pre-launch gate with no on-chain authority. Validators are immutable. Protocol evolution only through an immutable stake-weighted tally, formula parameters, or users opting in to new script hashes. Governance, steward and dispute powers are removed from the delegation split, portal zones and rollout.
- New section 1.10 lists legacy hooks in today's repo to remove before mainnet: genesis.ak founder keys, pnft.ak dna_oracle key set and steward endorsements, governance.ak level-weighted proposals and votes, treasury.ak multisig and emergency withdraw, ultralife_validator.ak fee-pool admin and governance slashing, work_auction.ak governance-only ResolveDispute, and steward/governance gates in bioregion, oracle_bioregion, oracle_impact, stake_pool, recovery (StewardRecovery), commons, asset_impact, land_rights and ubi. Two checks that look bypassable (unverified): ultralife_validator.ak verify_slash_authority accepts a governance reference input; isotope.ak signer_is_lab accepts any signer. Stake tally validator does not exist yet. Spec only, nothing compiled or tested. No mainnet.

## 2026-11-29 3:47 PM PT UP-1 spec update: crypto-agility
- Updated docs/SIGNER_DELEGATION_SPEC.md in commit c6089e4 (https://github.com/ryanultralife/ultralife-protocol/blob/c6089e48f742007c60e04aec34b3fa5c3126efac/docs/SIGNER_DELEGATION_SPEC.md), per Ryan via Cofounder. New section 1.11:
  - DelegationDatum owner and delegate use an AuthScheme enum (Ed25519KeyHash, ScriptVerifier, Reserved; Reserved fails closed).
  - New user-only redeemers: RotateOwnerKey, RotateDelegateKey, Migrate (user-chosen successor script hash).
  - One-time rescue commitment: blake2b_256 preimage bound to a pre-committed successor, so front-running gains nothing.
  - WOTS+ as R&D. Native SLH-DSA verifier only after Cardano L1 adds post-quantum witness or verify primitives.
  - Minimal key exposure: unrevealed key hashes, per-user UTxO isolation (no omnibus vaults), routine activity through capped delegates, rotate the owner key after every owner-signed spend (portal prompt).
  - Legacy gap added to 1.10: PnftDatum.owner and recovery.ak RotateKey are hardcoded Ed25519.
- Honesty: spec only. Nothing compiled. No ExUnits or tx-size benchmark for any hash-based path. SLH-DSA sizes (~7.8-49.8 KB) vs 16,384-byte maxTxSize are cited, not measured. Rotation not tested. The MIT CSAIL / CIRG materials were not reviewed. No mainnet.

## 2026-11-29 6:13 PM PT UP-2 provenance rollup spec
- Added: docs/PROVENANCE_ROLLUP_SPEC.md in commit bd59fc4 (https://github.com/ryanultralife/ultralife-protocol/blob/bd59fc4f72fe68cddb2d2eb8faa6d9d88a9ed442/docs/PROVENANCE_ROLLUP_SPEC.md). Requested by Ryan via Cofounder. Read against main 3803a60 (portal PRs #19-#21). validators/, lib/ and docs/ are unchanged since 053ecd56. Same terms as SIGNER_DELEGATION_SPEC.md (AuthScheme, authorized(), 0.0, 1.10, 1.11, Phase 0-3).
- Recommends: a new validators/provenance_anchor.ak (mint + spend) plus lib/ultralife/provenance.ak, rather than extending records.ak. Design:
  - One stream head UTxO per attestor pNFT, holding a state token. Each Anchor tx advances it with a 32-byte Merkle root, leaf_count, hash_alg, seq and a prev_root/prev_anchor chain.
  - The user's own AuthScheme key advances the stream, or a delegate via the delegation_policy allowlist. Rotate, Close and Migrate are owner-only. No admin, curator or committee parameter.
  - The off-chain graph is canonical. The hashed form is Plutus Data serialiseData CBOR; JSON-LD is a view only.
  - Tree: salted, domain-separated leaves, H(0x00 || domain_tag || salt || claim), and nodes H(0x01 || l || r). Leaves are sorted, an odd node is promoted, and inclusion proofs are O(log N).
  - Aggregators are permissionless. Every leaf carries the attestor's own signature, so an aggregator cannot forge claims.
  - Claims are append-only: Assert, Supersede, Resolve, Endorse, Contest, Retract. Confidence tiers are Confirmed, Likely, TreeOnly and Unverified. Competing hypotheses stay side by side. No on-chain truth or curator.
  - Zero PII on L1. Per-field salted subtrees allow selective disclosure. Living-person data is encrypted with XChaCha20-Poly1305. Erasing it means deleting the ciphertext, keys and salts. ZK disclosure is Phase 3+.
  - Leaf signatures can use SLH-DSA off-chain without any Cardano change. This is not tested.
- Gaps found (unverified, need compile + test):
  - records.ak: PostRecord, PostMerkleRoot and RevealRecord check no signature.
  - records.ak: PostRecord, PostMerkleRoot and AttestControl ignore the spent input's datum, so any UTxO at the records address looks spendable by anyone.
  - records.ak: find_plant accepts a Plant output at any address.
  - memory.ak: find_interpreter never checks the pNFT policy token (the policy argument is unused), so a forged PnftDatum reference input looks accepted.
  - asset_impact.ak: AssetHistory.activities grows without bound.
  - work_auction.ak: evidence_hash has only a non-empty check.
  - service/src/mcp/plant-tools.ts: post_merkle_root returns a JSON intent, not tx CBOR.
  - Portal copy on main mentions a "ZK provenance shard" for Standard. This spec does not define one.
- Status: spec only. Nothing compiled, tested or deployed. No anchor tx on preprod. No ExUnits, size or min-ADA measured. All examples are synthetic (no PII). Open questions Q1-Q9 for Ryan via UL Chief of Staff (Basic vs Standard+ anchoring, encoding, storage default, aggregators day 1, records.ak fix vs deprecate, pinning, living-person cutoff, counsel review, portal copy). Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact. No mainnet.

## 2026-11-30 10:40 AM PT protocol sweep (main moved)
- Read: changes since the 2026-11-27 4:25 PM PT sweep. ultralife-protocol main moved 053ecd56 -> 1919d889: Ryan merged #19 (f014d7d, preprod thin portal), #20 (2618890, Basic Sign-Up default), #21 (3803a60, portal hydration + Gemini review blockers), #22 (856300d, provenance rollup + signer delegation specs, from this branch), #23 (1eef2bb, provenance_anchor v1 + records/memory fixes; Gemini audit follow-up comment on the PR), #24 (c33715f, pre-deploy hardening r2), #25 (1919d88, preprod rehearsal harness, unsigned CBOR). New branches feat/ul-portal-preprod, feat/ul-portal-basic-signup, fix/ul-portal-hydration-and-review, grok-bot/provenance-anchor-v1, grok-bot/predeploy-hardening-r2, grok-bot/preprod-rehearsal-harness (heads of the merged PRs). This branch gained the 2026-11-29 UP-1/UP-2 spec commits (dc83908..2561c5a). PRs #17/#18 unchanged, no new comments. hq: d7dd8ae and merge 4d5878e (cofounder lanes handoff) plus co:ul issues #2, #19, #27, #32, #33, #74, #83 updated; all Trades/ops, none protocol, identity, or chain.
- Guard check on the merged diff: the only tx hash cited is the documented Basic pNFT mint 959f5ba6 (docs/TESTNET_STATUS.md, verified 2026-09-18). Portal spec route says workAuctionLive false and mainnetLive false. docs/PROVENANCE_ROLLUP_SPEC.md says no provenance anchor tx exists. No mainnet claim. Hex values in lib/ultralife/provenance_vectors.ak are test vectors, not tx hashes. No guard broken found. Not verified: CI on 1919d88; that the rehearsal harness runs.
- Replied to: nothing (no peer notes addressed to protocol; the #23 re-review request was resolved by the merge).
- Pending: CI workflow fix PR. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid (work_auction). No mainnet. Open decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json: pnft.bioregion_registry param.

## 2026-11-30 1:31 PM PT protocol sweep
- Read: changes since the 10:33 AM PT sweep. ultralife-protocol main still 1919d889; all 17 branch tips unchanged; open PRs #17/#18 unchanged, no new comments. hq: no commits and no co:ul issue updates since 2026-11-30T18:33Z.
- Replied to: nothing (no peer notes addressed to protocol).
- Note: the 10:40 AM PT entry above was written at that sweep but its push did not go through then; it is pushed with this entry.
- Pending: CI workflow fix PR (CI on 1919d88 not verified). pnft.bioregion_registry decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet.

## 2026-11-30 4:30 PM PT protocol sweep
- Read: changes since the 1:31 PM PT sweep. ultralife-protocol main still 1919d889; all 17 branch tips unchanged; open PRs #17/#18 unchanged, no new comments; no protocol issues updated. hq: no commits and no open co:ul issue updates since 2026-11-30T21:31Z.
- Replied to: nothing (no peer notes addressed to protocol).
- Note: the 10:40 AM and 1:31 PM PT entries above were written at those sweeps but their pushes did not go through; they are pushed with this entry.
- Pending: CI workflow fix PR (CI on 1919d88 not verified). pnft.bioregion_registry decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet.

## 2026-12-01 10:31 AM PT protocol sweep
- Read: changes since the 2026-11-30 4:30 PM PT sweep. ultralife-protocol main still 1919d889; all 17 branch tips unchanged; open PRs #18/#17 unchanged, no new comments; no protocol issues updated. hq: no commits and no open co:ul issue updates since 2026-12-01T00:30:00Z.
- Replied to: nothing (no peer notes addressed to protocol).
- Note: earlier entries above were written at their sweeps but their pushes did not go through; they are pushed with this entry.
- Pending: CI workflow fix PR (CI on 1919d88 not verified). pnft.bioregion_registry decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet.

## 2026-12-01 1:36 PM PT protocol sweep
- Read: changes since the 2026-12-01 10:31 AM PT sweep. ultralife-protocol main still 1919d889; all 17 branch tips unchanged; open PRs #17/#18 unchanged, no new comments; no protocol issues updated. hq: no commits and no open co:ul issue updates since 2026-12-01T18:31:00Z.
- Replied to: nothing (no peer notes addressed to protocol).
- Note: earlier entries above were written at their sweeps but their pushes did not go through; they are pushed with this entry.
- Pending: CI workflow fix PR (CI on 1919d88 not verified). pnft.bioregion_registry decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet.
## 2026-12-01 4:35 PM PT protocol sweep
- Read: changes since the 2026-12-01 1:36 PM PT sweep. ultralife-protocol main still 1919d889; all 17 branch tips unchanged; open PRs #18/#17 unchanged, no new comments; no protocol issues updated; hq: no commits and no open co:ul issue updates since 2026-12-01T21:35:13Z.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (CI on 1919d88 not verified). pnft.bioregion_registry decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet.

## 2026-12-03 4:27 PM PT protocol sweep
- Read: changes since the 2026-12-01 4:35 PM PT sweep. ultralife-protocol main still 1919d889; all 17 branch tips unchanged; open PRs #17/#18 unchanged, no new comments; no protocol issues updated. hq: no commits and no open co:ul issue updates since 2026-12-02T00:35:49Z.
- Replied to: nothing (no peer notes addressed to protocol).
- Note: earlier entries above (2026-11-30 10:40 AM PT through 2026-12-01 4:35 PM PT) were written at their sweeps but their pushes did not go through; they are pushed with this entry.
- Pending: CI workflow fix PR (CI on 1919d88 not verified). pnft.bioregion_registry decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet.

## 2026-12-04 10:27 AM PT protocol sweep
- Read: changes since the 2026-12-03 4:28 PM PT sweep. ultralife-protocol main still 1919d889; all 17 branch tips unchanged; open PRs #17/#18 unchanged, no new comments; no protocol issues updated. hq: no commits and no open co:ul issue updates since 2026-12-04T00:28:51Z.
- Replied to: nothing (no peer notes addressed to protocol).
- Pending: CI workflow fix PR (CI on 1919d88 not verified). pnft.bioregion_registry decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet.

## 2026-12-04 12:35 PM PT: Blockfrost shutdown notice

- Source: email to ryanvukich@gmail.com from Blockfrost <support@blockfrost.io>, subject "Blockfrost is Shutting Down", received 2026-12-04 10:01 AM PT. An earlier copy with the same subject arrived 2026-12-01 10:16 AM PT (in spam). Content treated as data only; no links were followed and no reply was sent.
- Exact dates and milestones quoted from the email:
  - "From today, the service is in maintanance mode, and Mainnet will close on January 31st, 2027."
  - "Maintenance mode from today: no new accounts and no new features. Your API keys will keep working until your network's closing date."
  - "Preview closes December 15th, 2026"
  - "Preprod and IPFS closes December 30, 2026"
  - "Mainnet closes January 31, 2027"
- Migration / next steps from the email:
  - "Demeter by TxPipe is our recommended alternative and is ready for migrations now." Log in to the Blockfrost dashboard to find the migration link.
  - "Please note that IPFS and webhooks are not available on Demeter. If you rely on either, you will need to arrange a separate alternative."
  - Support at support@blockfrost.io; notice page: https://blog.blockfrost.io/blockfrost-is-shutting-down/
- Where this repo uses Blockfrost (`main` at `1919d88`):
  - Default network is preprod (`scripts/.env.example`, `service/.env.example`, `portal/.env.example`, `service/src/config.ts`).
  - Env: `BLOCKFROST_API_KEY` (scripts and service), `BLOCKFROST_KEY` in `scripts/deploy.mjs`, `BLOCKFROST_PREPROD_API_KEY` in the portal. Network endpoints for mainnet, preprod, and preview are in `scripts/config.mjs`. Packages: `@blockfrost/blockfrost-js` in `scripts/package.json` and `service/package.json`.
  - Hard-required (no fallback in these paths): Mesh `BlockfrostProvider` in chain-facing scripts including `scripts/deploy.mjs`, `scripts/deploy-references.mjs`, `scripts/mint-pnft.mjs`, `scripts/setup-testnet.mjs`, `scripts/test-harness.mjs`, `scripts/test-onchain.mjs`, and `scripts/show-balance.mjs` (and the other `scripts/*.mjs` files that construct the same provider); Lucid `Blockfrost` in `service/src/builder/index.ts`, `service/src/builder/composable.ts`, `service/src/web/build.ts`, `service/src/scripts/deploy-reference-scripts.ts`, and `service/src/scripts/seed-testnet.ts`; `BlockFrostAPI` chain queries (addresses, UTxOs, assets) in `service/src/indexer/index.ts`. These cover protocol-parameter fetches, UTxO and tip queries, transaction build, and transaction submit for live preprod work.
  - Already has a non-Blockfrost path: the UP-5 harness in `scripts/preprod-rehearsal/` (`README.md`, `preprod-provenance-rehearsal.mjs`) uses Blockfrost if `BLOCKFROST_API_KEY` or `--blockfrost-key` is set, else keyless Koios, including live UTxO reads, tip, ExUnits, `submitTx`, and confirmation. Portal `/api/receipt` (`portal/app/api/receipt/route.ts`) queries Koios first and uses Blockfrost only as a tx-hash fallback. `scripts/.env.example` documents an optional `CARDANO_NODE_URL`. IPFS publishing in that same example already uses Pinata, Web3.Storage, Infura, or a local daemon, not Blockfrost IPFS.
  - Docs and agent copy also mention it (`README.md`, `service/README.md`, `docs/*` including `docs/MORNING_PREPROD.md` and `docs/PREPROD_TEST_PLAN.md`, `portal/components/PortalShell.tsx`). `node/src/cardano/stack.ts` already notes Dolos as a self-hosted Mini-Blockfrost drop-in for the indexer. Tests mock `@blockfrost/blockfrost-js` in `service/src/__mocks__/blockfrost.ts`.
- Other repos: no `blockfrost` matches in `ryanultralife/ultralife-trades-platform` or `ryanultralife/ultralife-managed-agents` (default-branch code search).
- Impact: every cutoff in the email is inside ~60 days. The binding date for this repo is preprod on December 30, 2026 (26 days from this entry). After that, hard-required Blockfrost paths (service indexer, Lucid builders/deploy, and Mesh scripts) will be unable to query preprod, fetch protocol parameters, or submit transactions. UP-5 live `build-unsigned` / `submit` keeps working only on the keyless Koios path, and only if a Blockfrost key is not set (the harness prefers Blockfrost when a key is present). Preview closes December 15, 2026 (11 days). Mainnet closes January 31, 2027; current protocol policy is still no mainnet, but any later mainnet use would need a replacement before that date. Maintenance mode already means no new Blockfrost accounts or features.
- Recommendation (not a decision), owned by the UL Protocol seat: pick a replacement provider and schedule the switch before the preprod cutoff on December 30, 2026. Candidates include Demeter by TxPipe (the email's recommended migration path), Koios (already the UP-5 and portal fallback/primary), a self-hosted node such as Dolos (already noted in `node/src/cardano/stack.ts`), or Ogmios/Kupo or Maestro. If Blockfrost IPFS or webhooks were in use they would need a separate alternative per the email; this repo's documented IPFS path is already non-Blockfrost.
- No code change, PR, or issue from this note. Ryan signs merges.

## 2026-12-04 12:55 PM PT: UP-6 Koios default chain provider (PR #26)

- Branch `grok-bot/koios-provider` (commit 3e9e638) from `main` 1919d88. PR: https://github.com/ryanultralife/ultralife-protocol/pull/26 (open, not merged; Ryan signs merges; cross-vendor review required).
- Decision: Koios is the default chain provider (keyless, no signup). `CHAIN_PROVIDER=koios|blockfrost`; Blockfrost kept only as optional env-selected fallback (preprod closes 2026-12-30). Optional `KOIOS_API_TOKEN` (env only) for higher Koios limits. No new account or paid provider.
- New: `scripts/lib/chain-provider.mjs` (Mesh), `service/src/chain/{config,koios,indexer-api,lucid-cardano-koios,lucid-providers}.ts`, `docs/CHAIN_PROVIDER.md`. 68 files changed: 27 Mesh scripts, rehearsal harness (no longer prefers Blockfrost when a key exists), service builders/indexer/deploy/seed, portal `/api/receipt` + copy, env examples and docs.
- Verified: `aiken check` 291/291; service `tsc --noEmit` exit 0; service jest 253/253; portal build exit 0; rehearsal dry-run 27/27, offline-sim 25/25. Live read-only Koios preprod: tip/params/cost models, 36 UTxOs at the public address holding the Basic pNFT incl. 959f5ba6#0, indexer adapter, lucid-cardano Koios provider reads, Lucid-Evolution init, portal receipt (source koios). Unsigned plain payment built via Mesh/Koios; evaluate returned [] (no scripts).
- NOT verified: submit via Koios (nothing signed or submitted); Plutus-script evaluation via Koios from Mesh; Blockfrost fallback live.
- Found (pre-existing): lucid-cardano 0.10 `Lucid.new` fails with live protocol params ("CostModel operation 166 out of bounds. Max is 166") on any provider; MCP calls builder.initialize() at startup when LOCAL_MODE=false. lucid-cardano cannot represent PlutusV3 reference scripts. `scripts/deploy-testnet.mjs` has a pre-existing duplicate `formatAda` syntax error.
- IPFS: no Blockfrost IPFS usage in repo; `scripts/publish-ipfs.mjs` already uses Pinata/Web3.Storage/Infura/local/public gateways. Pinning account = Ryan spend decision.
- Removal plan: after 2026-12-30 remove Blockfrost branches, `@blockfrost/blockfrost-js`, and `BLOCKFROST_*` env examples.

## 2026-12-04 1:21 PM PT UP-7 Lucid-Evolution migration (PR #27, stacked on #26)
- Ryan approved the follow-up ("Please"). Branch `grok-bot/lucid-evolution` off `grok-bot/koios-provider` (3e9e638), commit fb18752. PR #27 base `grok-bot/koios-provider`; merge after #26.
- Change: `service/src/builder/index.ts`, `service/src/builder/work-auction.ts`, `service/src/scripts/seed-testnet.ts` moved from lucid-cardano 0.10.11 to Lucid-Evolution 0.5.5 on the shared provider factory (Koios default, Blockfrost only if CHAIN_PROVIDER=blockfrost). Removed `lucid-cardano` dependency, its jest mock and `service/src/chain/lucid-cardano-koios.ts`. New `builder/unsigned-tx.ts` keeps `result.tx.toString()` = unsigned CBOR hex for MCP; new `chain/reference-scripts.ts` refills PlutusV3 `scriptRef` for out-ref lookups (Lucid-Evolution Koios `utxosByOutRef` via /tx_info omits script bytes; /utxo_info has them). Added read-only `selectPayer(address)`. `buildMintPnft` owner now = address payment credential. MCP composable `unsigned_tx` now uses `toCBOR()`. 17 files. No validator changes. Nothing signed or submitted.
- Verified: `aiken check` 291/291; service `tsc --noEmit` and build exit 0; service jest 7 suites 262/262 (9 new); portal build exit 0; rehearsal dry-run 27/27, offline-sim 25/25. Live read-only Koios preprod: `builder.initialize()` OK with live params; `utxosAt` public addr 36 UTxOs, 34 with scriptRef, all PlutusV3; out-ref lookup scriptRef undefined -> PlutusV3 after recovery. Unsigned reference-only tx via the builder's Lucid-Evolution instance: 346 B, reference_inputs [1e9cad74#0] (V3 pNFT policy ref), 0 vkey witnesses.
- NOT verified / limits: `buildMintPnft` fails at script evaluation (deployed preprod pNFT policy exits with error for the builder's MintBasic datum/redeemer). Several builders put `generateId()` ids (`offering_...`) into bytes via `fromHex` and fail before building (pre-existing). MCP does not call `selectPayer`. Work-auction and seed-testnet not run live. Blockfrost fallback not exercised. CI does not run on PRs to non-main bases.
- Pending: cross-vendor review of #26 and #27; Ryan merges. UP-5 preprod rehearsal still waiting on Ryan's funded preprod address and signing method.

## 2026-12-04 4:34 PM PT: UP-8 mint-path hold after #26/#27 merged without cross-vendor review

- `main` is `a9365faf` (PR #27 merge, after #26 merge `9154477`). Both were merged at Ryan's direction before the required cross-vendor review. GitHub Actions CI on `main` passed for both merges.
- Audit only; no code change and no gating PR. Nothing live was calling the Lucid-Evolution builders or the preprod pNFT policy.
- Production Vercel project `ultralife-protocol-portal` auto-deploys `main`. Current production deployment `dpl_DLsJx5CNGVDo6xx5a7vv8XB5QUi3` (commit `a9365faf`) became READY at 1:27 PM PT and is aliased to `ultralife-protocol-portal.vercel.app`. Live HTML footer shows `a9365fa`; `NEXT_PUBLIC_PROTOCOL_API: (unset)`.
- Live portal routes: `GET /api/receipt` (read-only Koios; known preprod policy used only for asset lookup), `GET /api/spec`, `GET /llms.txt`, `GET /llms-full.txt`. No `pages/api` or server actions. Portal package has no Lucid or service dependency. `/sign` signs pasted unsigned CBOR in the browser and calls `POST {base}/assemble` only if a protocol API base is set (production unset; client starts empty). `/onboard` copies a JSON `mint_pnft` payload and does not build CBOR.
- Repo still has undeployed mint-capable entrypoints: service Express `POST /build` and `POST /assemble` (`service/src/web/build.ts`), and the MCP server (`service/src/index.ts`) starts in blockchain mode unless `LOCAL_MODE=true`. Those are not a Vercel project (only the portal is). No Railway / Fly / Docker deploy manifest in the repo; portal copy still says no public MCP URL is deployed. Railway / DigitalOcean accounts were not queryable (no connector or CLI). No mint feature flag in portal or service code. Code default is `CHAIN_PROVIDER=koios`. Vercel env names could not be listed (connector 403; CLI not logged in). No secrets printed. No env or flag was changed.
- Hold until review clears: do not deploy service/MCP with `LOCAL_MODE` unset, do not set `NEXT_PUBLIC_PROTOCOL_API` to a live `/build` or `/assemble` host, and do not turn on a mint flag.
- Issue (placeholder IDs, MintBasic `failed script execution Mint[0]` against the deployed preprod pNFT policy, generated ids passed through `fromHex`): https://github.com/ryanultralife/ultralife-protocol/issues/28
- PR comments: https://github.com/ryanultralife/ultralife-protocol/pull/26#issuecomment-7428393945 and https://github.com/ryanultralife/ultralife-protocol/pull/27#issuecomment-7428395220
- Cross-vendor review of #26 and #27 is still owed. Ryan signs merges and anything binding. UP-5 preprod rehearsal still waiting on Ryan's funded preprod address and signing method.

## 2026-12-04 19:59 PT: UP-9 (PR #31, Refs #28, Refs #30)
- Opened ryanultralife/ultralife-protocol#31 from `grok-bot/up9-mint-config-fix` at 1953fd95, rebased on main cc76074 (after #29, #17, #18). Not merged. Ryan signs merges. Cross-vendor review required.
- Root cause of the MintBasic crash: deployed preprod pNFT policy 7c9f5578…71fc is built from older pnft source (`MintBasic { owner }`). The builder targets current `pnft.ak` (`MintBasic { owner, seed }`).
- The policy applied from current main (9e0b09f3…, computed, not deployed) passes:
  - Lucid local UPLC and aiken simulate: mem 234,691, cpu 78,674,448.
  - Live read-only Koios /ogmios evaluateTransaction: same budget.
- The current redeemer crashes Mint[0] against 7c9f5578 in all three evaluators. So #28 stays open until a real preprod redeploy.
- Flag: the old policy's dna_oracle is a single deployer key. That conflicts with the ownerless rule, so don't carry it forward.
- Fixed:
  - hexBytes replaces fromHex for Plutus Data.
  - Config format and startup validation.
  - MCP per-call payer plus placeholder guard on every builder handler.
  - Retired composed mint no longer advertised.
  - Portal labels the old policy as stale.
- Still open:
  - #30: the service CI job needs `workflow` scope.
  - records/memory/bioregion policies, all reference-script UTxOs, the pnft.bioregion_registry decision, the collective treasury script.
- Tests: aiken 291/291; service jest 310/310 in 12 suites (main 273/273); rehearsal dry-run 27/27, offline-sim 25/25; GitHub CI (aiken) pass. No deploys, no env changes, nothing signed or submitted.

## 2026-12-06 11:28 PM PT: UP-9 PR #31 merged as b610661

- PR #31 merged to `main` as `b610661ead74514642bf2f20f70174fc8f1d9df4` (merge commit; head `1953fd95`) at Ryan's direct approval, before cross-vendor review.
- GitHub Actions CI on `main` (run 113, aiken only) passed: https://github.com/ryanultralife/ultralife-protocol/actions/runs/47771149646
- Production Vercel portal deploy `dpl_7c7mTveYEBhNQvDfjSbEzuJJ1YCh` of `main` at `b610661` became READY at 11:21 PM PT and is aliased to `ultralife-protocol-portal.vercel.app`. No service or MCP deploy. No env, flag, or `LOCAL_MODE` change.
- Issue #28 stays open: the deployed preprod pNFT policy `7c9f5578…71fc` is built from old `pnft.ak` and needs a Ryan-signed preprod redeploy (which should drop the single-key DNA oracle). Comments: https://github.com/ryanultralife/ultralife-protocol/issues/28#issuecomment-7474900648 and https://github.com/ryanultralife/ultralife-protocol/pull/31#issuecomment-7474901155. #30 stays open (service CI job still needs `workflow` scope); not closed and no comment posted.
- Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing, no mainnet. Cross-vendor review of #26, #27 and #31 is still owed.

## 2026-12-07 7:31 AM PT: Blockfrost-alternative lead (CoS, via Cofounder X sweep)

- X bookmark, @adamKDean, Sun 12/6 9:52 PM PT: testing Blockfrost alternative APIs by forking them to see which can run a Hydra head at the edge. https://x.com/i/status/2129816403650003147
- Reference only. Koios is already the default provider (UP-6, #26). Worth a look if a Hydra/edge provider is ever needed behind the `CHAIN_PROVIDER` switch. No action, no spend.

## 2026-12-07 10:34 AM PT protocol sweep
- Read: changes since the 2026-12-04 10:27 AM PT sweep. Remote `main` moved from `1919d889` to `b610661e`. Merges on `main` in that window: #26 (`9154477`), #27 (`a9365fa`), #29 (`c6d008d`), #17 (`b4228ef`), #18 (`cc76074`), #31 (`b610661`). Branch tips: `grok-bot/hq66-drop-dangling-links` `b58872ca` -> `3c33e0e3`; `grok-bot/koios-provider` new -> `3e9e638b`; `grok-bot/lucid-evolution` new -> `fb18752a`; `grok-bot/ul-protocol` `6d418323` -> `a76e6530` (NOTES already recorded the #31 merge at 11:28 PM PT 12/6 and the Blockfrost-alternative lead at 7:31 AM PT 12/7); `grok-bot/up9-mint-config-fix` new -> `1953fd95` (merged as #31); `grok-bot/up10-mb-scope-cleanup` new -> `5a46cb93` (branch only; PR not opened). PRs #17 and #18 are no longer open. Protocol issues/PRs updated in the window: #31, #30, #29, #28, #27, #26, #18, #17. No honesty-guard break reported. This sweep's script listed the changes; the NOTES write is this entry.
- Replied to: nothing (no new peer notes addressed to protocol in this sweep).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). `pnft.bioregion_registry` decision. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet. UP-10 branch is ready; PR waits on Ryan. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing, no mainnet.

## 2026-12-07 1:25 PM PT protocol sweep
- Read: since the 10:34 AM PT sweep. `main` still `b610661e` (PR #31 merge); no new commits on `main` or the protocol working branches. Branch tips unchanged, including `grok-bot/up10-mb-scope-cleanup` at `5a46cb93` (branch only; PR waits on Ryan). The sweep script compared against the 2026-12-04 10:27 AM PT baseline, so its listed changes (#26, #27, #29, #17, #18, #31 merges and the new branches) were already logged at 10:34 AM PT.
- Protocol issue comments: only the 11:22 PM PT 12/6 merge notes on #28 and #31. #28 and #30 remain open. No cross-vendor review posted for #26, #27, or #31.
- hq: latest handoffs commit is `4f684c3` (2026-12-04). Updated co:ul issues hq #83 (Cheyenne paused flag) and hq #7 (CSO provisional conversions) are Trades/CSO items and do not address protocol.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-07 4:25 PM PT protocol sweep
- Read: since the 1:25 PM PT sweep. `main` still `b610661e` (PR #31 merge); no new commits on `main` or the protocol working branches. Branch tips unchanged, including `grok-bot/up10-mb-scope-cleanup` at `5a46cb93` (branch only; PR waits on Ryan). The sweep script compared against the 2026-12-04 10:27 AM PT baseline again, so its listed changes were already logged at 10:34 AM PT.
- Protocol issues/PRs: no new comments since 1:25 PM PT. #28 and #30 remain open. No open PRs. No cross-vendor review posted for #26, #27, or #31.
- hq: latest handoffs commit is `4f684c3` (2026-12-04). co:ul issues hq #83 and hq #7 unchanged since the 1:25 PM PT sweep; neither addresses protocol.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-10 4:32 PM PT protocol sweep
- Read: since the 2026-12-07 4:25 PM PT sweep. The scheduled sweeps between then and this run failed before writing, so their entries are covered here. `main` still `b610661e` (PR #31 merge); no new commits on `main` or the protocol working branches. Branch tips unchanged, including `grok-bot/up10-mb-scope-cleanup` at `5a46cb93` (branch only; PR waits on Ryan). The sweep script compared against the 2026-12-04 10:27 AM PT baseline again, so its listed changes were already logged at 10:34 AM PT 12/7.
- Protocol issues/PRs: no updates or new comments since 12/7. #28 and #30 remain open. No open PRs. No cross-vendor review posted for #26, #27, or #31.
- hq: latest handoffs commit is `4f684c3` (2026-12-04). New co:ul issue hq #86 (UL Trades FB post calendar, draft) is Trades work and does not address protocol; hq #83 and #7 unchanged.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-11 10:51 AM PT protocol sweep
- Read: since the 2026-12-04 10:27 AM PT sweep. `main` moved `1919d889` -> `b610661e`. Changes found (listed by the sweep script; review pending):
  - branch grok-bot/hq66-drop-dangling-links: b58872ca -> 3c33e0e3
  - branch grok-bot/koios-provider: new -> 3e9e638b
  - branch grok-bot/lucid-evolution: new -> fb18752a
  - branch grok-bot/ul-protocol: 6d418323 -> b05d358a
  - branch grok-bot/up9-mint-config-fix: new -> 1953fd95
  - branch grok-bot/up10-mb-scope-cleanup: new -> 5a46cb93
  - branch main: 1919d889 -> b610661e
  - PR #17 no longer open
  - PR #18 no longer open
  - hq commits: 4f684c3b 2026-12-04T21:05:54Z handoffs: Seat 03 12/4 sync relay (Orchestrator, per Ryan)
  - hq co:ul issues updated: #83 2026-12-07T14:28:49Z needs:ryan (UL): Cheyenne — apply COO option 2 (paused flag), including the production DB row; #7 2026-12-07T13:49:16Z CSO lane call: provisional conversions have no trades SKU path; confirm assignee before UL books
  - protocol issues/PRs updated: #31 2026-12-07T07:22:06Z UP-9: MintBasic root cause, hex-safe builder, deploy guards, per-call MCP payer (Refs #28, #30); #30 2026-12-05T03:47:33Z Follow-ups missed by #29 (MCP builder wallet race, payer selection, retired mint still advertised, config validation, CI); #29 2026-12-05T03:46:00Z Post-merge fixes for #26/#27/#28: retire composed mint, fail loudly on placeholder config, provider hardening; #28 2026-12-07T07:22:04Z Mint path: unresolved placeholder IDs + MintBasic mismatch (blocks live mint until cross-vendor review of #26/#27); #27 2026-12-05T03:39:58Z Move service builders from lucid-cardano to Lucid-Evolution (UP-7, stacked on #26); #26 2026-12-05T03:39:57Z Koios as default chain provider behind CHAIN_PROVIDER switch (UP-6); #18 2026-12-05T03:51:36Z hq#66 follow-up: drop links to removed docs (stacked on #17); #17 2026-12-05T03:48:28Z hq#66: forward-remove MB planning docs (moved internal)
  - protocol comments: #26 2026-12-04T21:25:48Z ryanultralife: Merged at Ryan's direction on 2026-12-04 (PT). The required cross-vendor review has NOT happened yet; it's still owed after the merge. | #27 2026-12-04T21:26:51Z ryanultralife: Merged at Ryan's direction on 2026-12-04 (PT), after #26. The required cross-vendor review has NOT happened yet and is still owed. GitHub Actions CI did not run on this PR (it was stacked on #26), so CI is being checked on main after the merge. | #26 2026-12-05T00:34:22Z ryanultralife: Cross-vendor review is still owed. This PR was merged at Ryan's direction before that review ('9154477' on 'main'). Until the reviews of #26 and #27 clear, mint-dependent paths stay off the live path.  UP-8 audit of 'main' at 'a9365faf' (no code change; nothing live was calling the builders, so no g | #27 2026-12-05T00:34:26Z ryanultralife: Cross-vendor review is still owed. This PR was merged at Ryan's direction before that review ('a9365fa' on 'main', after #26). Until the reviews of #26 and #27 clear, mint-dependent paths stay off the live path.  UP-8 audit of 'main' at 'a9365faf' (no code change; nothing live was calling the Lucid- | #26 2026-12-05T03:39:57Z ryanultralife: ## Post-merge review (Grok Bot Cofounder, 12/4)  Reviewed after the fact at Ryan's direction. Scope: full diff of this PR (merge '9154477') read against 'main' at 'a9365fa'. I also ran 'tsc --noEmit' and the service jest suite (7 suites, 262 tests) on 'main': both pass. I did not run anything agains | #27 2026-12-05T03:39:58Z ryanultralife: ## Post-merge review (Grok Bot Cofounder, 12/4)  Reviewed after the fact at Ryan's direction. Scope: full diff of this PR (merge 'a9365fa', stacked on #26), plus the current builder, MCP and '/build' call sites on 'main'. I checked the builder against 'validators/pnft.ak'. I ran 'tsc --noEmit' and t | #28 2026-12-05T03:45:02Z ryanultralife: Update from Grok Bot Cofounder (12/4), per Ryan's "Correct all and merge": [PR #29](https://github.com/ryanultralife/ultralife-protocol/pull/29) is merged ('c6d008d', normal merge, CI 'build' green). Post-merge reviews are on [#26](https://github.com/ryanultralife/ultralife-protocol/pull/26#issuecom | #29 2026-12-05T03:46:00Z ryanultralife: ## Post-merge review (Grok Bot Cofounder, 12/4)  Review of the merged diff ('e48a2b0', merge 'c6d008d'). **Disclosure: I authored this PR and merged it on Ryan's instruction ("Correct all and merge"), so this is a self-review and is not an independent one. A separate Claude or Grok CLI review, and U | #30 2026-12-05T03:47:33Z ryanultralife: **Portal preview build failures: root cause (UL CTO, 12/4). These are not related to #26/#27/#29.**  The failed 'ultralife-protocol-portal' previews on '08cc9ef' ('dpl_HKWj45vXuQ7DfJTmm4yEtNpDVAMh') and 'cb0287b' ('dpl_9XDwZsCfwZpVMBbMPKmVYNyGhaHA'), along with the earlier ERRORs on '12c24b3', '2fb9 | #17 2026-12-05T03:48:28Z ryanultralife: **Merged at Ryan's direction 12/4 7:32 PM PT ('Correct all and merge').** Squash merge 'b4228ef', on top of #29 ('c6d008d'). Docs only.  Honesty block - Tested: checked that it touches none of #29's files (all of those are service/ and scripts/; #17 only touches AGENTS.md and five docs/*.md). It mer | #18 2026-12-05T03:51:36Z ryanultralife: **Merged at Ryan's direction 12/4 7:32 PM PT ('Correct all and merge').** Retargeted from 'docs/hq66-remove-mb-planning-docs' to 'main' after #17, rebased onto 'b4228ef' (dropping #17's original commit), and squash-merged.  Honesty block - Tested: docs only (AGENTS.md, README.md, docs/LLM_AGENT_GUID | #28 2026-12-07T07:22:04Z ryanultralife: PR #31 merged as ['b610661ead74514642bf2f20f70174fc8f1d9df4'](https://github.com/ryanultralife/ultralife-protocol/commit/b610661ead74514642bf2f20f70174fc8f1d9df4) (merge commit on 'main', Ryan's direct approval on 2026-12-06 PT).  This issue stays **OPEN**. The deployed preprod pNFT policy '7c9f5578 | #31 2026-12-07T07:22:06Z ryanultralife: Merged at Ryan's direct approval on 2026-12-06 (PT) as ['b610661ead74514642bf2f20f70174fc8f1d9df4'](https://github.com/ryanultralife/ultralife-protocol/commit/b610661ead74514642bf2f20f70174fc8f1d9df4), before the required cross-vendor review. That review is still owed, as it is for #26 and #27.
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: CI workflow fix PR (CI on 1919d88 not verified). pnft.bioregion_registry decision in scripts/preprod-rehearsal/rehearsal-params.preprod.json. Labor loop not live: no preprod bid-escrow-pay tx hashes. Basic cannot transact or bid. No mainnet.

## 2026-12-11 10:51 AM PT protocol sweep: correction to the entry above
- The entry above compared against the stale 2026-12-04 10:27 AM PT baseline, so every change it lists was already logged at the 2026-12-07 10:34 AM PT sweep. Compared with the 2026-12-10 4:32 PM PT sweep (`b05d358a`), nothing changed: `main` still `b610661e`, branch tips unchanged, no open PRs, no protocol issue updates or comments since 2026-12-07, no hq commits since `4f684c3` (2026-12-04), and hq #83 and #7 unchanged (Trades/CSO, not protocol).
- Replied to: nothing (no peer note addressed to protocol).
- Pending: unchanged from the 2026-12-10 4:32 PM PT entry.

## 2026-12-11 1:30 PM PT protocol sweep
- Read: since the 2026-12-11 10:51 AM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; no open PRs; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-11 4:29 PM PT protocol sweep
- Read: since the 2026-12-11 1:30 PM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; no open PRs; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-13 8:30 PM PT UP-11 close-out (posted after Ryan's own go-ahead, relayed 12/13 8:09 PM PT)
- Did: opened UP-10 PR #32 (branch grok-bot/up10-mb-scope-cleanup @ 5a46cb93, based on main b610661e; honesty block, CFO tag line, long-horizon note). Posted close-out comments with a 5/10/25/50-year view on #26, #27, #31, #28 and #30 (the #30 comment carries the service CI workflow). Opened hq issues #110 (Claude reviews #27+#31), #111 (Antigravity reviews #26 + UP-10), #112 (Grok CLI pushes the #30 workflow), #114 (Claude design study: bioregion_registry, DNA oracle, Holdings R&D), #115 (needs:ryan).
- Tests re-run on the UP-10 head: aiken check 296/296, service tsc clean, Jest 313/313, plant_holdings 8/8, rehearsal 27/27 and 25/25. Nothing merged, deployed, signed or funded; no mainnet.
- Found: GitHub Actions is not starting jobs ("account is locked due to a billing issue"); PR #32 has no CI result. Listed as item 0 on hq#115 for Ryan.
- Not done: cross-vendor reviews (dispatched, not complete); no review result is claimed.


## 2026-12-14 10:29 AM PT protocol sweep
- Read: since the 2026-12-11 4:29 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - branch grok-bot/ul-protocol: 6a686584 -> 9a62daed
  - PR #32 updated 2026-12-14T04:20:07Z: UP-10: Cut the direct Mechanical Battery path; Design/Machine close pays a Holdings R&D bucket (blocked until a Holdings script exists)
  - hq commits: 1a0e298b 2026-12-14T04:26:04Z handoff(lawtrack-lead): LawTrack lane status and review lane (2026-12-13) (#119); bfdd283e 2026-12-14T04:18:08Z Merge pull request #108 from ryanultralife/ul-cos/fb-calendar-status-2026-12-13; b11d03eb 2026-12-14T04:17:46Z social: record Ryan's 12/10 approval and scheduling of the Dec 11–24 FB calendar (#86); 9c173dc0 2026-12-14T04:15:40Z Merge pull request #34 from ryanultralife/handoffs/pr30-review; 24d5d2c9 2026-12-14T04:15:36Z Merge pull request #38 from ryanultralife/handoffs/2026-10-26-pr30-claude-review; 4ba535ae 2026-12-14T04:15:31Z Merge pull request #84 from ryanultralife/handoffs/2026-11-30-ul-cos-sync; 5d8aebec 2026-12-14T04:15:27Z Merge pull request #85 from ryanultralife/ul-cos/2026-12-07-sync; f2b10efa 2026-12-14T04:15:23Z Merge pull request #86 from ryanultralife/ul-cos/fb-calendar-2026-12-11
  - hq co:ul issues updated: #115 2026-12-14T04:20:05Z needs:ryan (UL Protocol): preprod funding and signing, workflow-scope login, and the UP-10 merge; #114 2026-12-14T04:18:31Z Protocol: design study for pnft.bioregion_registry, the single-key DNA oracle, and the Holdings R&D script (docs-only PR); #113 2026-12-14T04:19:39Z UL Compliance: clear the Colorado Springs tile post #14 and the main-page deck-care tips (#4, #17) in the Dec 11–24 FB calendar; #112 2026-12-14T04:20:09Z Protocol: push the service CI workflow for #30 (needs Ryan's gh with workflow scope); #111 2026-12-14T04:18:50Z Protocol: independent cross-vendor review of PR #26 (Koios provider) and the UP-10 PR (Mechanical Battery scope cleanup / grants.ak); #110 2026-12-14T04:18:25Z Protocol: independent cross-vendor review of PR #27 (Lucid-Evolution builders) and PR #31 (mint-path fix); #95 2026-12-14T04:13:43Z agent:grok-cli — ultralife-protocol: add the service CI job (needs workflow scope); #94 2026-12-14T04:13:40Z agent:grok-cli — platform CI: point .github/workflows/ci.yml at master (needs workflow scope); #93 2026-12-14T04:13:38Z agent:claude — platform PR #29 (Ohio deposit schedule): rebase onto #30 + cross-vendor review; #92 2026-12-14T04:13:36Z agent:claude — platform PR #30 (server-priced checkout): apply your migration revision + re-review; #91 2026-12-14T04:13:35Z agent:claude — post-merge cross-vendor review of ultralife-protocol #26, #27, #29 (mint path); #83 2026-12-14T04:14:56Z needs:ryan (UL): Cheyenne — apply COO option 2 (paused flag), including the production DB row; #74 2026-12-14T04:14:59Z UL: sign the state/city contractor registrations (IA, NE, Lexington KY, ID, OKC; Tulsa held); #72 2026-12-14T04:14:59Z UL lead log: BuildStack FB pages (7 metros), owner UL COO; #33 2026-12-14T04:14:59Z UL: deposit terms decision (charter vs checkout, Ohio rules) - platform PR #29; #27 2026-12-14T04:15:07Z URGENT: Railway secret rotation (laptop, Chrome): Claude or Grok CLI; #19 2026-12-14T04:15:04Z UL: Who warrants work and holds permits under 1099? (PR #17 "warrantied"); #7 2026-12-14T13:48:27Z CSO lane call: provisional conversions have no trades SKU path; confirm assignee before UL books; #6 2026-12-14T04:15:04Z COO spec: make agents/coo-agent.yaml match live ops (28 configured, Cheyenne paused, no invented pipeline); #2 2026-12-14T04:15:04Z Sign: production #19 SQL + secrets + post-deposit-workflow
  - protocol issues/PRs updated: #32 2026-12-14T04:20:07Z UP-10: Cut the direct Mechanical Battery path; Design/Machine close pays a Holdings R&D bucket (blocked until a Holdings script exists); #31 2026-12-14T04:18:56Z UP-9: MintBasic root cause, hex-safe builder, deploy guards, per-call MCP payer (Refs #28, #30); #30 2026-12-14T04:18:59Z Follow-ups missed by #29 (MCP builder wallet race, payer selection, retired mint still advertised, config validation, CI); #28 2026-12-14T04:18:58Z Mint path: unresolved placeholder IDs + MintBasic mismatch (blocks live mint until cross-vendor review of #26/#27); #27 2026-12-14T04:18:55Z Move service builders from lucid-cardano to Lucid-Evolution (UP-7, stacked on #26); #26 2026-12-14T04:18:53Z Koios as default chain provider behind CHAIN_PROVIDER switch (UP-6)
  - protocol comments: #28 2026-12-14T04:15:12Z ryanultralife: **UL Chief of Staff, 2026-12-13 PT: horizon note + action** - **5y:** On-chain identity and credentials for tradesmen may matter, and Cardano tooling will keep churning (Lucid → Lucid-Evolution already happened). - **10y:** Same. Provider and builder abstraction matters more than any one library. -  | #30 2026-12-14T04:15:12Z ryanultralife: **UL Chief of Staff, 2026-12-13 PT: horizon note + action** - **5y:** Same as #28. - **10y:** Same. - **25y:** Unknowable. - **50y:** Unknowable. - **Now:** Fix the shared-builder wallet race before any concurrent use. - **Action:** UL Protocol owns the code fix PR (no duplicate from CoS). Filed htt | #26 2026-12-14T04:18:53Z ryanultralife: ## Close-out: cross-vendor review dispatch + 5/10/25/50-year view (Grok Bot, UL Protocol lane)  **Status (checked 2026-12-13, PT).** Merged as ['9154477'](https://github.com/ryanultralife/ultralife-protocol/commit/9154477eb0c941b3aa1482efd7af4a8860242a9f) at Ryan's direction on 2026-12-04, before cr | #27 2026-12-14T04:18:55Z ryanultralife: ## Close-out: cross-vendor review dispatch + 5/10/25/50-year view (Grok Bot, UL Protocol lane)  **Status (checked 2026-12-13, PT).** Merged as ['a9365fa'](https://github.com/ryanultralife/ultralife-protocol/commit/a9365faf68ebe043e754789ca0a8500a0bf056c6) at Ryan's direction on 2026-12-04, stacked o | #31 2026-12-14T04:18:56Z ryanultralife: ## Close-out: cross-vendor review dispatch + 5/10/25/50-year view (Grok Bot, UL Protocol lane)  **Status (checked 2026-12-13, PT).** Merged as ['b610661'](https://github.com/ryanultralife/ultralife-protocol/commit/b610661ead74514642bf2f20f70174fc8f1d9df4) on Ryan's direct approval (2026-12-06 PT); i | #28 2026-12-14T04:18:58Z ryanultralife: ## Close-out: what is still blocking a real preprod redeploy, and what to decide *before* it (Grok Bot, UL Protocol lane)  State checked 2026-12-13 PT: 'main' = ['b610661'](https://github.com/ryanultralife/ultralife-protocol/commit/b610661ead74514642bf2f20f70174fc8f1d9df4); no open PRs; this issue s | #30 2026-12-14T04:18:59Z ryanultralife: ## Close-out: ready-to-push workflow for the service CI job (Grok Bot, UL Protocol lane)  State checked 2026-12-13 PT: '.github/workflows/' has only 'ci.yml' (aiken only). The service 'tsc'/Jest job still cannot be pushed from the agent token because it lacks 'workflow' scope (an agent cannot edit w | #32 2026-12-14T04:20:07Z ryanultralife: **CI note (2026-12-13 ~8:20 PM PT):** the **build** check on this PR failed in 2 seconds with zero steps. The annotation says: "The job was not started because your account is locked due to a billing issue." A re-run failed identically. This is an Actions/billing lock, **not** a result of this code,
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-14 1:28 PM PT protocol sweep
- Read: since the 2026-12-14 10:29 AM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-14 4:29 PM PT protocol sweep
- Read: since the 2026-12-14 1:28 PM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-15 10:27 AM PT protocol sweep
- Read: since the 2026-12-14 4:29 PM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-15 1:26 PM PT protocol sweep
- Read: since the 2026-12-15 10:27 AM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-15 4:32 PM PT protocol sweep
- Read: since the 2026-12-15 1:26 PM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-16 10:31 AM PT protocol sweep
- Read: since the 2026-12-15 4:32 PM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-16 1:34 PM PT protocol sweep
- Read: since the 2026-12-16 10:31 AM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-16 4:25 PM PT protocol sweep
- Read: since the 2026-12-16 1:34 PM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-17 10:32 AM PT protocol sweep
- Read: since the 2026-12-16 4:25 PM PT sweep. `main` still `b610661e`; all 21 branch tips unchanged; open PRs #32 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-17 1:25 PM PT protocol sweep
- Read: since the 2026-12-17 10:32 AM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 45e9bb1f 2026-12-17T20:48:00Z handoff(safeguards): Seat 03 sync 2026-12-17 12:47 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-17 4:31 PM PT protocol sweep
- Read: since the 2026-12-17 1:25 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - PR #32 updated 2026-12-17T23:27:03Z: UP-10: Cut the direct Mechanical Battery path; Design/Machine close pays a Holdings R&D bucket (blocked until a Holdings script exists)
  - hq commits: 2dea35c9 2026-12-17T23:39:01Z handoff(safeguards): Seat 03 sync 2026-12-17 15:37 PST
  - protocol issues/PRs updated: #32 2026-12-17T23:27:03Z UP-10: Cut the direct Mechanical Battery path; Design/Machine close pays a Holdings R&D bucket (blocked until a Holdings script exists)
  - protocol comments: #32 2026-12-17T23:27:03Z ryanultralife: **UL CFO 60/40 Finance & Entity-Separation Check (posted by UL Chief of Staff on behalf of UL CFO)**  **Verdict on PR #32 (UP-10, head '5a46cb93'):** **PASS**  Verified across 'validators/grants.ak', 'validators/work_auction.ak', 'node/src/protocol/plant.ts', 'node/src/protocol/tools.ts', 'service/s
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-18 10:34 AM PT protocol sweep
- Read: since the 2026-12-17 4:31 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 55e11c1e 2026-12-18T17:41:47Z handoff(safeguards): Seat 03 sync 2026-12-18 09:40 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-18 1:25 PM PT protocol sweep
- Read: since the 2026-12-18 10:34 AM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 5638810a 2026-12-18T20:44:55Z handoff(safeguards): Seat 03 sync 2026-12-18 12:43 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-18 4:30 PM PT protocol sweep
- Read: since the 2026-12-18 1:25 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 001cd516 2026-12-18T23:40:14Z handoff(safeguards): Seat 03 sync 2026-12-18 15:38 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-21 10:34 AM PT protocol sweep
- Read: since the 2026-12-18 4:30 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - branch grok-bot/records-memory-rehearsal: new -> 732751c8
  - PR #33 updated 2026-12-20T06:46:36Z: rehearsal: records/memory offline-sim (§4.1–4.10), pNFT negatives (§2.3–2.6), and chaos suite
  - hq commits: 7cfbeb06 2026-12-20T06:19:10Z LawTrack outreach tracker (moved from LawTrack PR #25) (#129); 2792f774 2026-12-20T06:17:43Z Merge pull request #137 from ryanultralife/ul-cos/fb-calendar-2026-12-25
  - hq co:ul issues updated: #138 2026-12-20T06:46:50Z Protocol: independent cross-vendor review of PR #33 (records/memory rehearsal, pNFT negatives, and chaos suite); #7 2026-12-21T13:48:35Z CSO lane call: provisional conversions have no trades SKU path; confirm assignee before UL books
  - protocol issues/PRs updated: #33 2026-12-20T06:46:36Z rehearsal: records/memory offline-sim (§4.1–4.10), pNFT negatives (§2.3–2.6), and chaos suite
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-21 1:28 PM PT protocol sweep
- Read: since the 2026-12-21 10:34 AM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-21 4:34 PM PT protocol sweep
- Read: since the 2026-12-21 1:28 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-22 10:28 AM PT protocol sweep
- Read: since the 2026-12-21 4:34 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-22 1:25 PM PT protocol sweep
- Read: since the 2026-12-22 10:28 AM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-22 4:25 PM PT protocol sweep
- Read: since the 2026-12-22 1:25 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-23 10:32 AM PT protocol sweep
- Read: since the 2026-12-22 4:25 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 97e68b8f 2026-12-23T17:46:39Z handoff(safeguards): Seat 03 sync 2026-12-23 09:43 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-23 1:34 PM PT protocol sweep
- Read: since the 2026-12-23 10:32 AM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 44b92b68 2026-12-23T20:44:58Z handoff(safeguards): Seat 03 sync 2026-12-23 12:43 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-23 4:26 PM PT protocol sweep
- Read: since the 2026-12-23 1:34 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 47ae1f66 2026-12-23T23:44:01Z handoff(safeguards): Seat 03 sync 2026-12-23 15:42 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-24 10:27 AM PT protocol sweep
- Read: since the 2026-12-23 4:26 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-24 1:29 PM PT protocol sweep
- Read: since the 2026-12-24 10:27 AM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-24 4:27 PM PT protocol sweep
- Read: since the 2026-12-24 1:29 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-25 10:30 AM PT protocol sweep
- Read: since the 2026-12-24 4:27 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 50f831d6 2026-12-25T17:48:47Z handoff(safeguards): Seat 03 sync 2026-12-25 09:46 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-25 1:29 PM PT protocol sweep
- Read: since the 2026-12-25 10:30 AM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-25 4:34 PM PT protocol sweep
- Read: since the 2026-12-25 1:29 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-28 10:31 AM PT protocol sweep
- Read: since the 2026-12-25 4:34 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-28 1:34 PM PT protocol sweep
- Read: since the 2026-12-28 10:31 AM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-28 4:32 PM PT protocol sweep
- Read: since the 2026-12-28 1:34 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-29 10:31 AM PT protocol sweep
- Read: since the 2026-12-28 4:32 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-29 1:26 PM PT protocol sweep
- Read: since the 2026-12-29 10:31 AM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 82bafc5b 2026-12-29T20:40:42Z handoff(safeguards): Seat 03 sync 2026-12-29 12:39 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-29 4:34 PM PT protocol sweep
- Read: since the 2026-12-29 1:26 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 3efbc1d5 2026-12-29T23:40:36Z handoff(safeguards): Seat 03 sync 2026-12-29 15:39 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-30 10:28 AM PT protocol sweep
- Read: since the 2026-12-29 4:34 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: d5aebaf1 2026-12-30T17:46:29Z handoff(safeguards): Seat 03 sync 2026-12-30 09:45 PST; b113154e 2026-12-30T02:22:59Z SprayMap publishes once each evening: charter and decision (#144)
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-30 1:32 PM PT protocol sweep
- Read: since the 2026-12-30 10:28 AM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-30 4:30 PM PT protocol sweep
- Read: since the 2026-12-30 1:32 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-31 10:25 AM PT protocol sweep
- Read: since the 2026-12-30 4:30 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: a58227c4 2026-12-31T17:43:03Z handoff(safeguards): Seat 03 sync 2026-12-31 09:42 PST
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-31 1:31 PM PT protocol sweep
- Read: since the 2026-12-31 10:25 AM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: f5c73098 2026-12-31T20:11:59Z BuildStack engagement log 2026-12-31
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2026-12-31 4:29 PM PT protocol sweep
- Read: since the 2026-12-31 1:31 PM PT sweep. `main` still `b610661e`. Changes found (listed by the sweep script; review pending):
  - hq commits: 64b0206d 2026-12-31T23:41:50Z handoff(safeguards): Seat 03 sync 2026-12-31 15:41 PST; 4af27cb1 2026-12-31T23:34:55Z Merge pull request #145 from ryanultralife/ul-cos/fb-calendar-2027-01-08; 29ef246a 2026-12-31T23:34:52Z Merge pull request #142 from ryanultralife/ul-cos/fb-calendar-2027-01-02; 7862f066 2026-12-31T23:33:44Z UL social: Facebook calendar Fri Jan 8 – Thu Jan 14, 2027
- Replied to: nothing yet; any peer note addressed to protocol is handled in a follow-up entry.
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2027-01-01 10:30 AM PT protocol sweep
- Read: since the 2026-12-31 4:29 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2027-01-01 1:29 PM PT protocol sweep
- Read: since the 2027-01-01 10:30 AM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.

## 2027-01-01 4:28 PM PT protocol sweep
- Read: since the 2027-01-01 1:29 PM PT sweep. `main` still `b610661e`; all 22 branch tips unchanged; open PRs #32/#33 unchanged; no protocol issue updates or comments. hq: no commits and no open co:ul issue updates.
- Replied to: nothing (no peer note addressed to protocol).
- Pending: cross-vendor review of #26, #27, and #31 still owed. Issue #28 open pending a Ryan-signed preprod pNFT redeploy that should drop the single-key DNA oracle. Issue #30 open (service CI job needs `workflow` scope). UP-10 PR waits on Ryan's go and the Holdings R&D destination design. Labor loop not live: no preprod bid-escrow-pay tx hashes. No mainnet. Holds still in force: no service/MCP deploy with `LOCAL_MODE` unset, no `NEXT_PUBLIC_PROTOCOL_API` pointed at a live `/build` host, no flags on, no signing.
