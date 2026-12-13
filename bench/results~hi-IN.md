# Voice bench results

Run 2026-12-13T04:38:11.745Z. 82 reference phrases (hi, en, mr, bn, kn, te), audio from `bench\audio`.

| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 82 | 0 | 0.0% | 0.0% | 100.0% | 0 | 0 ms | 0 ms |
| sarvam | 82 | 0 | 84.0% | 73.9% | 62.2% | 11 | 208 ms | 390 ms |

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
| hi | 22 | 0 | 55.9% | 50.7% | 100.0% |
| en | 12 | 0 | 93.1% | 89.7% | 75.0% |
| mr | 12 | 0 | 69.6% | 49.0% | 41.7% |
| bn | 12 | 0 | 102.8% | 92.3% | 58.3% |
| kn | 12 | 0 | 104.4% | 90.0% | 41.7% |
| te | 12 | 0 | 101.7% | 91.0% | 25.0% |

First 12 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| en-05 | fifty fine | 55। | asked back |
| en-10 | rekha did not come | रेखा डिड नॉट कम। | {} |
| en-11 | ten thousand loan needed | 10,000 लोन नीडेड। | asked back |
| mr-01 | शंभर बचत पाचशे हप्ता | 100 बचत, 500 हफ्ता। | {"savings":100} |
| mr-02 | मीना शंभर बचत पाचशे हप्ता | मीना 100 बचत 500 हफ्ता। | {"savings":100} |
| mr-03 | साडेतीनशे हप्ता | 350 हफ्ता। | {"savings":350} |
| mr-04 | दीड हजार हप्ता | 1500 हफ्ता। | {"savings":1500} |
| mr-05 | अडीच हजार हप्ता | 2500 हफ्ता। | {"savings":2500} |
| mr-06 | दोन हजार पाचशे हप्ता | 2500 हफ्ता। | {"savings":2500} |
| mr-10 | वीस दंड | वीज दंड। | {} |
| bn-01 | গীতা একশো সঞ্চয় পাঁচশো কিস্তি | गीता 100, संचय 500, किस्ती। | {"savings":100} |
| bn-02 | একশো সঞ্চয় পাঁচশো কিস্তি | 100 संचय, 500 किस्ती। | {"savings":100} |
