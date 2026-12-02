// В каждой строке: перевод, английский, немецкий и беларуский.
// Пустая строка разделяет уровни сложности внутри темы.
const topics = {
  'Путешествия': `
поезд|train|der Zug|цягнік
билет|ticket|die Fahrkarte|білет
карта|map|die Landkarte|мапа
автобус|bus|der Bus|аўтобус
паспорт|passport|der Reisepass|пашпарт
пляж|beach|der Strand|пляж

чемодан|suitcase|der Koffer|валізка
пересадка|transfer|der Umstieg|перасадка
путеводитель|guidebook|der Reiseführer|даведнік для падарожнікаў
обратный билет|return ticket|die Rückfahrkarte|зваротны білет
остановка|stop|die Haltestelle|прыпынак
туристическая страховка|travel insurance|die Reiseversicherung|турыстычная страхоўка
туристический маршрут|travel route|die Reiseroute|турыстычны маршрут

камера хранения|left-luggage office|die Gepäckaufbewahrung|камера захоўвання
таможенная декларация|customs declaration|die Zollerklärung|мытная дэкларацыя
досрочный выезд|early departure|die vorzeitige Abreise|датэрміновы ад’езд
гостевой дом|guesthouse|die Pension|гасцявы дом
бронирование с возможностью отмены|refundable reservation|die stornierbare Buchung|браніраванне з магчымасцю адмены
транзитная виза|transit visa|das Transitvisum|транзітная віза
посадочный талон|boarding pass|die Bordkarte|пасадачны талон
`,
  'Работа': `
работа|work|die Arbeit|праца
офис|office|das Büro|офіс
встреча|meeting|die Besprechung|сустрэча
команда|team|das Team|каманда
начальник|boss|der Chef|кіраўнік
задание|task|die Aufgabe|заданне
договор|contract|der Vertrag|дамова

собеседование|job interview|das Vorstellungsgespräch|сумоўе
зарплата|salary|das Gehalt|заробак
резюме|résumé|der Lebenslauf|рэзюмэ
рабочая смена|work shift|die Arbeitsschicht|працоўная змена
обратная связь|feedback|die Rückmeldung|зваротная сувязь
переговоры|negotiations|die Verhandlungen|перамовы
должностные обязанности|job duties|die Dienstpflichten|службовыя абавязкі
испытательный срок|probation period|die Probezeit|выпрабавальны тэрмін

охрана труда|occupational safety|der Arbeitsschutz|ахова працы
коллективный договор|collective agreement|der Tarifvertrag|калектыўная дамова
сменный график|shift schedule|der Schichtplan|графік змен
профессиональная переподготовка|vocational retraining|die berufliche Umschulung|прафесійная перападрыхтоўка
урегулирование споров|dispute resolution|die Streitbeilegung|урэгуляванне спрэчак
компенсация расходов|expense reimbursement|die Kostenerstattung|кампенсацыя выдаткаў
полномочия|authority|die Befugnisse|паўнамоцтвы
преемственность|continuity|die Kontinuität|пераемнасць
`,
  'Повседневная жизнь': `
утро|morning|der Morgen|раніца
вечер|evening|der Abend|вечар
ключ|key|der Schlüssel|ключ
деньги|money|das Geld|грошы
вода|water|das Wasser|вада
сумка|bag|die Tasche|торба

покупки|shopping|der Einkauf|пакупкі
уборка|cleaning|das Aufräumen|прыбіранне
распорядок дня|daily routine|der Tagesablauf|распарадак дня
будильник|alarm clock|der Wecker|будзільнік
квитанция|receipt|die Quittung|квітанцыя
подарочная упаковка|gift wrap|das Geschenkpapier|падарункавая ўпакоўка

бытовые расходы|household expenses|die Haushaltsausgaben|бытавыя выдаткі
предварительная запись|appointment booking|die Terminvereinbarung|папярэдні запіс
семейный бюджет|household budget|das Haushaltsbudget|сямейны бюджэт
непредвиденные обстоятельства|unforeseen circumstances|die unvorhergesehenen Umstände|непрадбачаныя абставіны
возврат покупки|return of goods|die Warenrückgabe|вяртанне пакупкі
срок хранения|shelf life|die Haltbarkeit|тэрмін захоўвання
посылка с отслеживанием|tracked parcel|das Paket mit Sendungsverfolgung|пасылка з адсочваннем
`,
  'Образование': `
школа|school|die Schule|школа
урок|lesson|die Unterrichtsstunde|урок
тетрадь|notebook|das Heft|сшытак
учитель|teacher|der Lehrer|настаўнік
оценка|grade|die Note|адзнака
ученик|pupil|der Schüler|вучань
звонок на урок|school bell|die Schulklingel|званок на ўрок

учебник|textbook|das Lehrbuch|падручнік
расписание уроков|class timetable|der Stundenplan|расклад урокаў
поступление|admission|die Zulassung|паступленне
лекция|lecture|die Vorlesung|лекцыя
стипендия|scholarship|das Stipendium|стыпендыя
полугодие|half-year|das Halbjahr|паўгоддзе
учебное пособие|study guide|das Lehrmittel|навучальны дапаможнік

система оценивания|grading system|das Bewertungssystem|сістэма ацэньвання
критическое мышление|critical thinking|das kritische Denken|крытычнае мысленне
обязательный предмет|compulsory subject|das Pflichtfach|абавязковы прадмет
внеурочная деятельность|extracurricular activities|die außerschulischen Aktivitäten|пазаўрочная дзейнасць
подтверждение квалификации|proof of qualification|der Qualifikationsnachweis|пацвярджэнне кваліфікацыі
учебная нагрузка|study workload|der Lernaufwand|навучальная нагрузка
взаимная проверка|peer assessment|die gegenseitige Bewertung|узаемная праверка
проверка источников|source verification|die Quellenprüfung|праверка крыніц
`,
  'IT': `
компьютер|computer|der Computer|камп’ютар
экран|screen|der Bildschirm|экран
клавиатура|keyboard|die Tastatur|клавіятура
мышь|mouse|die Maus|мыш
файл|file|die Datei|файл
папка|folder|der Ordner|папка
пароль|password|das Passwort|пароль
ссылка|link|der Link|спасылка
поиск|search|die Suche|пошук
сайт|website|die Webseite|сайт

браузер|browser|der Browser|браўзер
обновление|update|die Aktualisierung|абнаўленне
резервная копия|backup|die Sicherungskopie|рэзервовая копія
исходный код|source code|der Quellcode|зыходны код
база данных|database|die Datenbank|база даных
подключение|connection|die Verbindung|падключэнне
учётная запись|account|das Benutzerkonto|уліковы запіс
вложение|attachment|der Anhang|далучэнне
электронная таблица|spreadsheet|die Tabellenkalkulation|электронная табліца
сетевой адрес|network address|die Netzwerkadresse|сеткавы адрас
удалённый доступ|remote access|der Fernzugriff|аддалены доступ
вычисление|computation|die Berechnung|вылічэнне

совместимость|compatibility|die Kompatibilität|сумяшчальнасць
многопоточность|multithreading|das Multithreading|шматпаточнасць
сжатие без потерь|lossless compression|die verlustfreie Kompression|сцісканне без страт
переносимость|portability|die Portabilität|пераноснасць
пропускная способность|bandwidth|die Bandbreite|прапускная здольнасць
сборка проекта|project build|der Projekt-Build|зборка праекта
проверка подлинности|authentication|die Authentifizierung|праверка сапраўднасці
непрерывная интеграция|continuous integration|die kontinuierliche Integration|бесперапынная інтэграцыя
распределённая система|distributed system|das verteilte System|размеркаваная сістэма
контроль версий|version control|die Versionsverwaltung|кантроль версій
машиночитаемый формат|machine-readable format|das maschinenlesbare Format|машыначытальны фармат
обработка исключений|exception handling|die Ausnahmebehandlung|апрацоўка выключэнняў
управление памятью|memory management|die Speicherverwaltung|кіраванне памяццю
задержка сети|network latency|die Netzwerklatenz|затрымка сеткі
кэширование|caching|die Zwischenspeicherung|кэшаванне
очередь сообщений|message queue|die Nachrichtenwarteschlange|чарга паведамленняў
восстановление данных|data recovery|die Datenwiederherstellung|аднаўленне даных
обратная совместимость|backward compatibility|die Abwärtskompatibilität|зваротная сумяшчальнасць
`,
  'Еда и кафе': `
хлеб|bread|das Brot|хлеб
суп|soup|die Suppe|суп
чай|tea|der Tee|гарбата
яблоко|apple|der Apfel|яблык
сыр|cheese|der Käse|сыр
меню|menu|die Speisekarte|меню

закуска|appetizer|die Vorspeise|закуска
гарнир|side dish|die Beilage|гарнір
основное блюдо|main course|das Hauptgericht|асноўная страва
блюдо дня|dish of the day|das Tagesgericht|страва дня
приправы|seasonings|die Gewürze|прыправы

пищевая ценность|nutritional value|der Nährwert|харчовая каштоўнасць
непереносимость лактозы|lactose intolerance|die Laktoseintoleranz|непераноснасць лактозы
цельнозерновая мука|wholemeal flour|das Vollkornmehl|суцэльназерневая мука
без предварительного заказа|without pre-ordering|ohne Vorbestellung|без папярэдняй замовы
сезонные продукты|seasonal produce|die saisonalen Lebensmittel|сезонныя прадукты
`,
  'Дом': `
стол|table|der Tisch|стол
стул|chair|der Stuhl|крэсла
окно|window|das Fenster|акно
дверь|door|die Tür|дзверы
комната|room|das Zimmer|пакой
лампа|lamp|die Lampe|лямпа

лестница|stairs|die Treppe|лесвіца
выключатель|light switch|der Lichtschalter|выключальнік
подоконник|windowsill|die Fensterbank|падаконнік
одеяло|blanket|die Decke|коўдра
кладовая|pantry|die Speisekammer|камора
земельный участок|plot of land|das Grundstück|зямельны ўчастак

коммунальные платежи|utility bills|die Nebenkosten|камунальныя плацяжы
теплоизоляция|thermal insulation|die Wärmedämmung|цеплаізаляцыя
несущая стена|load-bearing wall|die tragende Wand|апорная сцяна
напольное покрытие|flooring|der Bodenbelag|падлогавае пакрыццё
договор аренды|lease agreement|der Mietvertrag|дамова арэнды
капитальный ремонт|major renovation|die Grundsanierung|капітальны рамонт
водосточная труба|downspout|das Fallrohr|вадасцёкавая труба
`,
  'Природа и погода': `
лес|forest|der Wald|лес
река|river|der Fluss|рака
снег|snow|der Schnee|снег
ветер|wind|der Wind|вецер
облако|cloud|die Wolke|воблака
трава|grass|das Gras|трава
солнце|sun|die Sonne|сонца

ливень|downpour|der Platzregen|залева
гроза|thunderstorm|das Gewitter|навальніца
густой туман|thick fog|der dichte Nebel|густы туман
оттепель|thaw|das Tauwetter|адліга
мороз|frost|der Frost|мароз
береговая линия|coastline|die Küstenlinie|берагавая лінія
заповедник|nature reserve|das Naturschutzgebiet|запаведнік
листопад|leaf fall|der Laubfall|лістапад

разнообразие видов|species diversity|die Artenvielfalt|разнастайнасць відаў
среда обитания|habitat|der Lebensraum|асяроддзе пражывання
порыв ветра|gust of wind|die Windböe|парыў ветру
затяжная засуха|prolonged drought|die lang anhaltende Dürre|працяглая засуха
переувлажнение почвы|soil waterlogging|die Staunässe im Boden|пераўвільгатненне глебы
таяние ледников|glacial melting|die Gletscherschmelze|раставанне ледавікоў
восстановление лесов|reforestation|die Wiederaufforstung|аднаўленне лясоў
`,
  'Здоровье': `
врач|doctor|der Arzt|лекар
зуб|tooth|der Zahn|зуб
аптека|pharmacy|die Apotheke|аптэка
боль|pain|der Schmerz|боль
кашель|cough|der Husten|кашаль
лекарство|medicine|das Medikament|лекі

рецепт|prescription|das Rezept|рэцэпт
перевязка|dressing change|der Verbandwechsel|перавязка
анализ крови|blood test|die Blutuntersuchung|аналіз крыві
побочный эффект|side effect|die Nebenwirkung|пабочны эфект
выздоровление|recovery|die Genesung|выздараўленне
растяжение связок|sprain|die Verstauchung|расцяжэнне звязак

артериальное давление|blood pressure|der Blutdruck|артэрыяльны ціск
профилактический осмотр|preventive checkup|die Vorsorgeuntersuchung|прафілактычны агляд
восстановление подвижности|regaining mobility|die Wiederherstellung der Beweglichkeit|аднаўленне рухомасці
направление к специалисту|specialist referral|die Überweisung zum Facharzt|накіраванне да спецыяліста
дыхательные пути|respiratory tract|die Atemwege|дыхальныя шляхі
пищеварительная система|digestive system|das Verdauungssystem|стрававальная сістэма
`,
  'Культура и досуг': `
книга|book|das Buch|кніга
музыка|music|die Musik|музыка
кино|cinema|das Kino|кіно
музей|museum|das Museum|музей
театр|theatre|das Theater|тэатр
танец|dance|der Tanz|танец
игра|game|das Spiel|гульня

выставка|exhibition|die Ausstellung|выстава
репетиция|rehearsal|die Probe|рэпетыцыя
спектакль|stage performance|die Theateraufführung|спектакль
автограф|autograph|das Autogramm|аўтограф
сцена|stage|die Bühne|сцэна
сценарий|screenplay|das Drehbuch|сцэнарый
зрители|audience|das Publikum|гледачы
аншлаг|sold-out show|die ausverkaufte Vorstellung|аншлаг

культурное наследие|cultural heritage|das Kulturerbe|культурная спадчына
реставрация фресок|fresco restoration|die Freskenrestaurierung|рэстаўрацыя фрэсак
авторское право|copyright|das Urheberrecht|аўтарскае права
литературная адаптация|literary adaptation|die Literaturadaption|літаратурная адаптацыя
декоративно-прикладное искусство|decorative arts|das Kunsthandwerk|дэкаратыўна-прыкладное мастацтва
открытая читка|public reading of a play|die öffentliche Stücklesung|адкрытая чытка п’есы
звукорежиссура|sound engineering|die Tontechnik|гукарэжысура
куратор выставки|exhibition curator|der Ausstellungskurator|куратар выставы
`
};

export const courseWords = Object.entries(topics).flatMap(([category, content]) =>
  content.trim().split('\n\n').flatMap((group, difficulty) =>
    group.split('\n').map(row => {
      const [ru, en, de, be] = row.split('|');
      return { category, difficulty, ru, en, de, be };
    })
  )
);
