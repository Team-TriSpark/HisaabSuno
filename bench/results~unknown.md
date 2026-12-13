# Voice bench results

Run 2026-12-13T04:38:30.844Z. 82 reference phrases (hi, en, mr, bn, kn, te), audio from `bench\audio`.

| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 82 | 0 | 0.0% | 0.0% | 100.0% | 0 | 0 ms | 0 ms |
| sarvam | 82 | 0 | 49.1% | 43.3% | 95.1% | 1 | 199 ms | 325 ms |

Field accuracy = our parser, run on the transcript, gives exactly the expected member and amounts. A failed call counts as a miss.
Confident wrong = the parser read amounts that are wrong and did not ask again (read-back is then the only guard). Keep it at 0.

- **reference**: our parser on the reference text itself (no speech engine): the best any engine can score
- **sarvam**: 82 of 82 phrases had audio

## reference by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 0.0% | 0.0% | 100.0% |
| en | 12 | 0 | 0.0% | 0.0% | 100.0% |
| mr | 12 | 0 | 0.0% | 0.0% | 100.0% |
| bn | 12 | 0 | 0.0% | 0.0% | 100.0% |
| kn | 12 | 0 | 0.0% | 0.0% | 100.0% |
| te | 12 | 0 | 0.0% | 0.0% | 100.0% |

## sarvam by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 58.2% | 52.8% | 95.5% |
| en | 12 | 0 | 47.2% | 41.7% | 91.7% |
| mr | 12 | 0 | 51.3% | 46.5% | 83.3% |
| bn | 12 | 0 | 48.3% | 43.4% | 100.0% |
| kn | 12 | 0 | 40.6% | 36.0% | 100.0% |
| te | 12 | 0 | 41.4% | 31.8% | 100.0% |

First 4 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| hi-18 | सत्तर किस्त | 70 ਕਿਸ਼ਤ। | asked back |
| en-05 | fifty fine | 55 | asked back |
| mr-04 | दीड हजार हप्ता | 1500 હપ્તા. | {"savings":1500} |
| mr-10 | वीस दंड | वीज दंड. | {} |
