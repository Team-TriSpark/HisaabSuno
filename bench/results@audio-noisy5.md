# Voice bench results

Run 2026-12-13T04:03:16.202Z. 70 reference phrases (hi, mr, bn, kn, en), audio from `bench\audio-noisy5`.

| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 70 | 0 | 0.0% | 0.0% | 100.0% | 0 | 0 ms | 0 ms |
| sarvam | 70 | 0 | 57.3% | 50.6% | 77.1% | 4 | 206 ms | 343 ms |

Field accuracy = our parser, run on the transcript, gives exactly the expected member and amounts. A failed call counts as a miss.
Confident wrong = the parser read amounts that are wrong and did not ask again (read-back is then the only guard). Keep it at 0.

- **reference**: our parser on the reference text itself (no speech engine): the best any engine can score
- **sarvam**: 70 of 70 phrases had audio

## reference by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 0.0% | 0.0% | 100.0% |
| en | 12 | 0 | 0.0% | 0.0% | 100.0% |
| mr | 12 | 0 | 0.0% | 0.0% | 100.0% |
| bn | 12 | 0 | 0.0% | 0.0% | 100.0% |
| kn | 12 | 0 | 0.0% | 0.0% | 100.0% |

## sarvam by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 73.7% | 65.8% | 59.1% |
| en | 12 | 0 | 44.1% | 39.1% | 91.7% |
| mr | 12 | 0 | 59.6% | 53.2% | 66.7% |
| bn | 12 | 0 | 53.2% | 46.0% | 83.3% |
| kn | 12 | 0 | 42.2% | 36.2% | 100.0% |

First 12 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| hi-01 | सौ बचत | 100 बच्चा 250। | asked back |
| hi-03 | सुनीता जी सौ बचत | सुनीता जी 100 बजंत। | asked back |
| hi-05 | पचास ब्याज | 50 42। | asked back |
| hi-08 | डेढ़ हज़ार किस्त | 1500, 2500। | asked back |
| hi-09 | साढ़े तीन सौ किस्त | 350.5 लाख। | asked back |
| hi-16 | पच्चीस बचत | 2575। | asked back |
| hi-17 | पैंतालीस बचत | 45 बचा। | asked back |
| hi-20 | दो सौ पचास किस्त | 250 के सुनीता जी। | asked back |
| hi-22 | paanch sau kisht | 500 स्किष्ट। | asked back |
| en-05 | fifty fine | 55. | asked back |
| mr-04 | दीड हजार हप्ता | 1500 हफ्ता. | {"savings":1500} |
| mr-07 | मीना आज आली नाही | मीना आज आली नाहीये मी. | {} |
