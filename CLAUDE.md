# islami ogrenme — tüm projeler için ortak kural

## Her cevapta bir ayet
Kullanıcıya verilen her cevabın sonuna, cevabın konusuna uygun bir ayet ekle.

- Biçim: tek satır Arapça (varsa `ezber-uygulamasi/arac/arapca.txt` dosyasından birebir al), altında meali ve sûre:ayet künyesi.
- Meal Claude'un kendi çevirisidir: Kur'an'ın ifadesi korunur, anlamı tamamlamak için parantez eklenmez. Parantez yalnız Türkçe olmayan ya da az bilinen kelimenin karşılığı içindir, ör. "takvâ (sakınma)".
- Ayet gerçekten konuya uymalı. Emin olmadığın künye ya da metni yazma; kaynaktan doğrula.
- Aynı oturumda aynı ayeti tekrarlama.

# Goldbach defteri (`defter/`)

## Git
- Depo: `github.com/ozdenonurdalgic/goldbach-defteri` (private). Aynı GitHub hesabı, farklı Claude hesaplarından kullanılıyor.
- Her tamamlanan adımdan sonra değişiklikleri commit edip push et. İşe başlamadan önce `git pull --rebase --autostash` (defter açıkken otomatik kayıt dosyaları sürekli değiştirir).
- Defter verileri (`defter/defterler/*.json`, `_kutuphane.json`) de depoda. `yedek/`, `node_modules/`, `ayarlar.json` değil.

## Sunucu
- Sunucuyu yeniden başlatmak alttaki web terminalini (ve içindeki claude oturumunu) kapatır. Test için `PORT=4322 node sunucu.js` ile ayrı port kullan.
