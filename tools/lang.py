"""Writes slowest-link.lang, the texts of the App Center in 26 languages."""
import json

app = json.load(open("app.json"))
TEXT = {
    "zh-cn": ("找出拷贝文件变慢的那一环：硬盘、NAS 网口、处理器，还是到您设备的线路。测试约 25 秒，告诉您哪一部分最慢以及怎样改善。拿着手机走遍全家，比较每个房间的速度。", "首次发布。"),
    "zh-hk": ("找出令複製檔案變慢的一環：硬碟、NAS 網絡埠、處理器，還是到您裝置的線路。測試約 25 秒，告訴您哪一部分最慢以及如何改善。拿着手機走遍全屋，比較每個房間的速度。", "首次發佈。"),
    "en-us": ("Finds the part that makes copying slow: the disks, the port of the NAS, its processor or the way to your device. A test of 25 seconds names the slowest link and tells you what helps. Walk through your home and compare the speed in every room.", "First release."),
    "ko-kr": ("복사가 느린 원인을 찾아냅니다. 디스크, NAS 네트워크 포트, 프로세서, 아니면 기기까지의 경로 중 어디가 문제인지 25초 테스트로 알려 주고 해결 방법을 제안합니다. 집 안을 돌아다니며 방마다 속도를 비교해 보세요.", "첫 번째 버전입니다."),
    "ja-jp": ("コピーが遅い原因を見つけます。ディスク、NASのネットワークポート、プロセッサー、それとも端末までの経路か。約25秒のテストで一番遅い部分と対処方法を示します。家の中を歩いて、部屋ごとの速度を比べることもできます。", "最初のリリースです。"),
    "de-de": ("Findet die Stelle, die das Kopieren bremst: die Festplatten, den Anschluss des NAS, seinen Prozessor oder den Weg zu Ihrem Gerät. Ein Test von 25 Sekunden nennt das langsamste Glied und sagt, was hilft. Gehen Sie durch die Wohnung und vergleichen Sie jedes Zimmer.", "Erste Version."),
    "fr-fr": ("Trouve ce qui ralentit la copie : les disques, le port du NAS, son processeur ou le chemin jusqu’à votre appareil. Un test de 25 secondes désigne le maillon le plus lent et dit ce qui aide. Parcourez la maison et comparez la vitesse dans chaque pièce.", "Première version."),
    "it-it": ("Trova il punto che rallenta la copia: i dischi, la porta del NAS, il processore o il percorso fino al tuo dispositivo. Un test di 25 secondi indica l’anello più lento e dice che cosa aiuta. Gira per casa e confronta la velocità in ogni stanza.", "Prima versione."),
    "es-es": ("Encuentra lo que frena las copias: los discos, el puerto del NAS, su procesador o el camino hasta su dispositivo. Una prueba de 25 segundos señala el eslabón más lento y dice qué ayuda. Recorra la casa y compare la velocidad en cada habitación.", "Primera versión."),
    "hu-hu": ("Megtalálja, mi lassítja a másolást: a lemezek, a NAS portja, a processzora vagy az eszközig vezető út. Egy 25 másodperces mérés megnevezi a leglassabb láncszemet, és elmondja, mi segít. Járja körbe a lakást, és hasonlítsa össze a szobákat.", "Első kiadás."),
    "pl-pl": ("Znajduje miejsce, które spowalnia kopiowanie: dyski, port NAS-a, jego procesor lub drogę do urządzenia. Test trwający 25 sekund wskazuje najwolniejsze ogniwo i podpowiada, co pomoże. Przejdź się po domu i porównaj prędkość w każdym pokoju.", "Pierwsza wersja."),
    "tr-tr": ("Kopyalamayı yavaşlatan yeri bulur: diskler, NAS bağlantı noktası, işlemci ya da cihazınıza giden yol. 25 saniyelik bir test en yavaş halkayı söyler ve neyin işe yarayacağını anlatır. Evi dolaşın ve her odadaki hızı karşılaştırın.", "İlk sürüm."),
    "ru-ru": ("Находит место, из-за которого копирование идёт медленно: диски, порт NAS, его процессор или путь до вашего устройства. Проверка за 25 секунд называет самое слабое звено и подсказывает, что поможет. Обойдите дом и сравните скорость в каждой комнате.", "Первый выпуск."),
    "pt-pt": ("Encontra o que trava as cópias: os discos, a porta do NAS, o processador ou o caminho até ao seu dispositivo. Um teste de 25 segundos aponta o elo mais lento e diz o que ajuda. Percorra a casa e compare a velocidade em cada divisão.", "Primeira versão."),
    "cs-cz": ("Najde místo, které brzdí kopírování: disky, port NASu, jeho procesor nebo cestu k vašemu zařízení. Test trvající 25 sekund označí nejpomalejší článek a poradí, co pomůže. Projděte byt a porovnejte rychlost v každém pokoji.", "První vydání."),
    "da-dk": ("Finder det led, der gør kopiering langsom: diskene, porten på NAS’en, dens processor eller vejen til din enhed. En test på 25 sekunder udpeger det langsomste led og fortæller, hvad der hjælper. Gå rundt i hjemmet, og sammenlign hastigheden i hvert rum.", "Første udgave."),
    "nl-nl": ("Vindt wat het kopiëren traag maakt: de schijven, de poort van de NAS, de processor of de weg naar uw apparaat. Een test van 25 seconden wijst de zwakste schakel aan en zegt wat helpt. Loop door het huis en vergelijk de snelheid in elke kamer.", "Eerste versie."),
    "nb-no": ("Finner det som gjør kopieringen treg: diskene, porten på NAS-en, prosessoren eller veien til enheten din. En test på 25 sekunder peker ut det tregeste leddet og forteller hva som hjelper. Gå rundt hjemme og sammenlign hastigheten i hvert rom.", "Første utgave."),
    "sv-se": ("Hittar det som gör kopieringen långsam: diskarna, porten på NAS:en, dess processor eller vägen till din enhet. Ett test på 25 sekunder pekar ut den långsammaste länken och berättar vad som hjälper. Gå runt hemma och jämför hastigheten i varje rum.", "Första versionen."),
    "el-gr": ("Βρίσκει τι καθυστερεί την αντιγραφή: τους δίσκους, τη θύρα του NAS, τον επεξεργαστή του ή τη διαδρομή ως τη συσκευή σας. Μια δοκιμή 25 δευτερολέπτων δείχνει τον πιο αργό κρίκο και λέει τι βοηθά. Περπατήστε στο σπίτι και συγκρίνετε την ταχύτητα σε κάθε δωμάτιο.", "Πρώτη έκδοση."),
    "ro-ro": ("Găsește ce încetinește copierea: discurile, portul NAS-ului, procesorul lui sau drumul până la dispozitivul dumneavoastră. Un test de 25 de secunde arată veriga cea mai lentă și spune ce ajută. Plimbați-vă prin casă și comparați viteza din fiecare cameră.", "Prima versiune."),
    "th-th": ("ค้นหาส่วนที่ทำให้การคัดลอกช้า ไม่ว่าจะเป็นดิสก์ พอร์ตของ NAS โปรเซสเซอร์ หรือเส้นทางไปยังอุปกรณ์ของคุณ ทดสอบเพียง 25 วินาทีก็รู้ว่าส่วนใดช้าที่สุดและควรแก้อย่างไร เดินไปรอบบ้านแล้วเปรียบเทียบความเร็วในแต่ละห้อง", "เวอร์ชันแรก"),
    "vi-vn": ("Tìm ra phần làm việc sao chép bị chậm: ổ đĩa, cổng mạng của NAS, bộ xử lý hay đường đến thiết bị của bạn. Bài đo 25 giây chỉ ra mắt xích chậm nhất và cách khắc phục. Hãy đi quanh nhà và so sánh tốc độ ở từng phòng.", "Phiên bản đầu tiên."),
    "id-id": ("Menemukan bagian yang membuat penyalinan lambat: disk, port NAS, prosesornya, atau jalur ke perangkat Anda. Tes 25 detik menunjukkan mata rantai paling lambat dan memberi tahu apa yang membantu. Berkelilinglah di rumah dan bandingkan kecepatan di tiap ruangan.", "Rilis pertama."),
    "ar-sa": ("يعثر على الجزء الذي يبطئ النسخ: الأقراص أو منفذ NAS أو المعالج أو الطريق إلى جهازك. اختبار مدته 25 ثانية يحدد أبطأ حلقة ويخبرك بما يفيد. تجوّل في المنزل وقارن السرعة في كل غرفة.", "الإصدار الأول."),
    "he-il": ("מוצא את החלק שמאט את ההעתקה: הדיסקים, יציאת הרשת של ה-NAS, המעבד שלו או הדרך אל המכשיר שלכם. בדיקה של 25 שניות מצביעה על החוליה האיטית ביותר ואומרת מה יעזור. הסתובבו בבית והשוו את המהירות בכל חדר.", "גרסה ראשונה."),
}
assert len(TEXT) == 26
with open(app["id"] + ".lang", "w", encoding="utf-8", newline="\n") as f:
    for tag, (text, note) in TEXT.items():
        assert text.strip() and '"' not in text + note
        f.write(f'[{tag}]\nname = "Slowest Link"\nauth = "{app["publisher"]}"\ndescript = "{text}"\nrelease_note = "{note}"\nimportant = ""\n\n')
