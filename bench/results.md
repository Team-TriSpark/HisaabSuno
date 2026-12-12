# Voice bench results

Run 2026-12-12T17:36:50.066Z. 70 reference phrases (hi, mr, bn, kn, en), audio from `bench\audio`.

| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 70 | 0 | 0.0% | 0.0% | 100.0% | 0 | 0 ms | 0 ms |
| sarvam | 70 | 0 | 48.5% | 43.6% | 97.1% | 0 | 197 ms | 293 ms |
| whisper-large-v3 | 70 | 0 | 55.8% | 28.3% | 50.0% | 6 | 7033 ms | 17569 ms |
| whisper-large-v3-prompt | 70 | 0 | 41.6% | 22.1% | 54.3% | 7 | 8792 ms | 15142 ms |
| whisper-small | 70 | 0 | 86.9% | 63.8% | 24.3% | 0 | 4243 ms | 5088 ms |

Field accuracy = our parser, run on the transcript, gives exactly the expected member and amounts. A failed call counts as a miss.
Confident wrong = the parser read amounts that are wrong and did not ask again (read-back is then the only guard). Keep it at 0.

- **reference**: our parser on the reference text itself (no speech engine): the best any engine can score
- **sarvam**: 70 of 70 phrases, saved transcripts (bench\transcripts\sarvam.json)
- **whisper-large-v3**: 70 of 70 phrases, saved transcripts (bench\transcripts\whisper-large-v3.json)
- **whisper-large-v3-prompt**: 70 of 70 phrases, saved transcripts (bench\transcripts\whisper-large-v3-prompt.json)
- **whisper-small**: 70 of 70 phrases, saved transcripts (bench\transcripts\whisper-small.json)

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
| hi | 22 | 0 | 55.9% | 50.7% | 100.0% |
| en | 12 | 0 | 47.2% | 41.7% | 91.7% |
| mr | 12 | 0 | 44.3% | 40.4% | 91.7% |
| bn | 12 | 0 | 48.3% | 43.4% | 100.0% |
| kn | 12 | 0 | 40.6% | 36.0% | 100.0% |

First 2 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| en-05 | fifty fine | 55 | asked back |
| mr-10 | वीस दंड | वीज दंड. | {} |

## whisper-large-v3 by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 53.5% | 36.7% | 63.6% |
| en | 12 | 0 | 44.7% | 36.8% | 91.7% |
| mr | 12 | 0 | 59.4% | 20.1% | 33.3% |
| bn | 12 | 0 | 77.9% | 27.7% | 16.7% |
| kn | 12 | 0 | 45.4% | 13.2% | 33.3% |

First 12 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| hi-01 | सौ बचत | सो बच़त | {} |
| hi-02 | सौ बचत पांच सौ किस्त | सौ बचत पानसो किस्त | {"savings":100} |
| hi-05 | पचास ब्याज | पचास ब्यास | asked back |
| hi-08 | डेढ़ हज़ार किस्त | देड़ हजार किस्त | {"instalment":1000} |
| hi-11 | सौ बचत पचास ब्याज बीस जुर्माना | 100 बच्चत, 50 ब्याज, 20 जुर्माना | asked back |
| hi-16 | पच्चीस बचत | पच्चीस बचट, | asked back |
| hi-21 | sau bachat paanch sau kisht | सो बचत पाज सो किष्टु | {} |
| hi-22 | paanch sau kisht | 500 किष्ट | asked back |
| en-01 | savings hundred, kisht five hundred | Savings 100, Kishtu 500. | asked back |
| mr-01 | शंभर बचत पाचशे हप्ता | शंबर बचत पाशे हपता | {} |
| mr-02 | मीना शंभर बचत पाचशे हप्ता | मीना शंबर बजद पाशे हपता | {} |
| mr-03 | साडेतीनशे हप्ता | साडे तीनशे हपता | {"savings":350} |

## whisper-large-v3-prompt by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 49.1% | 31.1% | 50.0% |
| en | 12 | 0 | 43.7% | 36.7% | 91.7% |
| mr | 12 | 0 | 31.8% | 8.4% | 50.0% |
| bn | 12 | 0 | 50.0% | 14.4% | 16.7% |
| kn | 12 | 0 | 26.9% | 12.4% | 66.7% |

First 12 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| hi-01 | सौ बचत | सो बचत, | {} |
| hi-02 | सौ बचत पांच सौ किस्त | सो बचत, पानसो, किस्त। | {} |
| hi-04 | पांच सौ किस्त | पांसो किस्त | {} |
| hi-08 | डेढ़ हज़ार किस्त | देड़ हजार किस्त | {"instalment":1000} |
| hi-10 | ढाई सौ किस्त | धाई सो किस्त? | {} |
| hi-11 | सौ बचत पचास ब्याज बीस जुर्माना | सव बचत, पचास ब्याज, बीज जुर्माना। | {"savings":50} |
| hi-15 | बारह सौ किस्त | बारासो किस्त | {} |
| hi-17 | पैंतालीस बचत | पैतालिस बचत | {} |
| hi-19 | निन्यानवे बचत | निन्यान्वे बचत | {} |
| hi-21 | sau bachat paanch sau kisht | सो बचत, पाज, सो, किश्तु। | {} |
| hi-22 | paanch sau kisht | पांसस किश्ट | {} |
| en-01 | savings hundred, kisht five hundred | Savings, 100, Kishtu, 500. | asked back |

## whisper-small by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 71.0% | 37.6% | 22.7% |
| en | 12 | 0 | 40.6% | 32.4% | 91.7% |
| mr | 12 | 0 | 91.8% | 30.7% | 8.3% |
| bn | 12 | 0 | 108.3% | 95.1% | 0.0% |
| kn | 12 | 0 | 136.1% | 145.2% | 0.0% |

First 12 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| hi-01 | सौ बचत | सो बच्ट! | {} |
| hi-02 | सौ बचत पांच सौ किस्त | सो बच्चत पान्सो किस्त | {} |
| hi-03 | सुनीता जी सौ बचत | सुनीदा जी सो बच्छत | {} |
| hi-04 | पांच सौ किस्त | पान्सो किस्त | {} |
| hi-05 | पचास ब्याज | पचास भ्याज | asked back |
| hi-07 | दो हज़ार बचत | 2,000 बच्च्त | asked back |
| hi-08 | डेढ़ हज़ार किस्त | देड हाजार किस्त | {} |
| hi-09 | साढ़े तीन सौ किस्त | साडे तीन्सो किस्त | {} |
| hi-10 | ढाई सौ किस्त | दाई सो किस्त | {} |
| hi-11 | सौ बचत पचास ब्याज बीस जुर्माना | सो बच्चत पच्चास भ्याज भीज जुर्माना | {} |
| hi-13 | रेखा को पांच हज़ार का लोन चाहिए | रिखा को पाज़ाजर का लोन चाईए | {} |
| hi-14 | सुनीता ने पांच सौ किस्त दी | सूनीता ने पान्सो किस्त दी | {} |
