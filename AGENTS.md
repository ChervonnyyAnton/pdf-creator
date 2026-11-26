# PDF Creator. Инструкции для агентов

Исполняемый код и встроенная конфигурация находятся в `index.html`. Публичные настройки описаны в `config-schema.json`, пример находится в `config.json`. Публичный артефакт строится в `.pages/pdf-creator/` и публикуется по пути `/pdf-creator/`.

- Перед ревью и правкой выберите затронутые требования `C-Fxx`, `C-Nxx` и `QA-Nxx`. [Спецификация](docs/specification.md) · [Общие требования](docs/common-requirements.md) · [Карта функций](docs/function-map.md)
- Для поиска и исправления дефектов используйте [Review & Remediation Rules](docs/review-and-remediation.md).
- Для приёмки, тестов и подтверждения публикации используйте [Validation & Verification Rules](docs/validation-and-verification.md).
- Сценарии по требованиям перечислены в `tests/requirements-app.json` и `tests/requirements-common.json`. Команды и формат машинных доказательств описаны в [протоколе тестов](docs/test-evidence.md).

В отчёте указывайте ревизию, проверенные требования, фактические результаты и открытые вопросы. Сохраняйте 100% функций, строк, операторов и исходов ветвей собственного браузерного кода по Istanbul.
