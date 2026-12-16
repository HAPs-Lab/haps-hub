# 0005. Codes and identifiers

Status: accepted (December 2026)

Every record has a hidden internal key that never changes; readable codes can be
corrected without breaking links.

| Thing | Code | Example |
| --- | --- | --- |
| Project or network | Short uppercase code | `GAPS`, `GAPS-MC` |
| Site | ECCC code: network, region, two-digit number (GMP code kept as secondary) | `GAPS_AF04`, `GAPS-MC_WE01` |
| Field sample | network_site_quarter_year_sampler, `_A`/`_B` for replicates; annual samples use the deployment quarter | `GAPS_AF04_Q1_2021_PUF` |
| Field blank | network_FB_site_quarter_year_sampler | `GAPS_FB_AF04_Q2_2021_PUF` |
| Lab blank | network_LB_extractiondate_sampler, `_A`/`_B` if several | `GAPS_LB_20240913_PUF` |
| Extraction batch | network_sampler_campaignyear_start-finish | `GAPS_SIP_2022_20231205-20231208` |
| Standard | preparer initials + lab-wide sequence + optional vial letter | `AS260`, `RP284c` |
| Procedure | SOP code with version; a new version is a new record | `EC-HAP-C-12-V3` |
| Person | unique initials (same as in standard codes) | |
| Publication | DOI where it exists | `10.1021/es062352x` |

Sample and blank codes are built by the apps, never typed. Kinds of standards:
mix or dilution. The specific vial used is recorded per sample in each batch.
