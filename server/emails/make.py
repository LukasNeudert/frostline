"""Builds the Emberail e-mail templates for Supabase Auth (server/emails/*.html).
Table layout + inline styles, so they look right in Gmail, Outlook, Apple Mail and Seznam."""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
HEADER = 'https://emberail.com/assets/email/email_header.jpg'
GAME = 'https://emberail.com/'


def page(preheader, title, intro, middle, outro):
    return f'''<!doctype html>
<html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>{title}</title></head>
<body style="margin:0;padding:0;background:#071331;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#071331;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#0b1a3a;border-radius:18px;overflow:hidden;border:2px solid #23396b;">
<tr><td><a href="{GAME}"><img src="{HEADER}" width="600" alt="Emberail" style="display:block;width:100%;height:auto;border:0;"></a></td></tr>
<tr><td style="padding:28px 32px 8px;font-family:Arial,Helvetica,sans-serif;color:#e6eeff;">
<h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;color:#ffd24a;font-family:Arial,Helvetica,sans-serif;">{title}</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:1.6;color:#d4e1ff;">{intro}</p>
</td></tr>
<tr><td style="padding:0 32px;">{middle}</td></tr>
<tr><td style="padding:20px 32px 28px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#9fb3d9;">{outro}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:12px;background:#ffc93c;"><a href="{GAME}" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:bold;color:#3a2200;text-decoration:none;font-family:Arial,Helvetica,sans-serif;">🚂 Zpět do hry</a></td></tr></table>
</td></tr>
<tr><td style="padding:18px 32px;background:#081530;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#7f93bd;">
Tento e-mail ti přišel, protože někdo zadal tuto adresu ve hře Emberail. Pokud jsi to nebyl(a) ty, e-mail klidně ignoruj — bez kódu se nikdo nepřihlásí.<br>
<span style="color:#5f73a0;">You received this because this address was entered in Emberail. If it wasn't you, just ignore it.</span><br><br>
<a href="{GAME}" style="color:#7fe9ff;text-decoration:none;">emberail.com</a> · <a href="{GAME}privacy.html" style="color:#7fe9ff;text-decoration:none;">Ochrana soukromí</a>
</td></tr>
</table></td></tr></table></body></html>
'''


def code_box(label):
    return f'''<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#071331;border:2px solid #ffc93c;border-radius:14px;">
<tr><td align="center" style="padding:20px 12px 6px;font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:2px;color:#9fe3ff;text-transform:uppercase;">{label}</td></tr>
<tr><td align="center" style="padding:4px 12px 20px;font-family:'Courier New',Courier,monospace;font-size:40px;font-weight:bold;letter-spacing:10px;color:#ffffff;">{{{{ .Token }}}}</td></tr>
</table>
<p style="margin:12px 0 0;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#9fb3d9;">Kód platí 1 hodinu · The code is valid for 1 hour</p>'''


TEMPLATES = {
    # new player: first code (Supabase "Confirm signup")
    'confirm_signup': ('🔥 Vítej v Emberailu! Tvůj kód: {{ .Token }}',
        page('Tvůj kód pro vytvoření účtu v Emberailu', 'Vítej na palubě, veliteli! 🚂',
             'Opiš tento kód do hry a tvůj účet je hotový. Za registraci tě ve hře čeká <b style="color:#ffd24a;">💎 300 diamantů a ⭐ 5 hvězd</b>.',
             code_box('Tvůj kód'),
             'Od teď se tvůj vlak ukládá do cloudu. Přihlas se stejným e-mailem na jakémkoli telefonu nebo počítači a pokračuj tam, kde jsi skončil.')),
    # returning player (Supabase "Magic Link")
    'magic_link': ('🔥 Tvůj přihlašovací kód do Emberailu: {{ .Token }}',
        page('Tvůj přihlašovací kód do Emberailu', 'Kotel tě čeká 🔥',
             'Opiš tento kód do hry a jsi přihlášený. Žádné heslo si pamatovat nemusíš — pokaždé ti pošleme nový kód.',
             code_box('Přihlašovací kód'),
             'Tvůj postup se načte z cloudu, přesně tam, kde jsi naposledy přiložil pod kotel.')),
    # e-mail address change (Supabase "Change Email Address")
    'change_email': ('Emberail: potvrď nový e-mail',
        page('Potvrzení nového e-mailu pro Emberail', 'Měníš e-mail k účtu ✉️',
             'Pro potvrzení nové adresy <b style="color:#ffd24a;">{{ .NewEmail }}</b> opiš do hry tento kód.',
             code_box('Potvrzovací kód'),
             'Pokud jsi o změnu nežádal(a), nic nedělej — tvůj účet zůstane beze změny.')),
    # "forgot password" — accounts have no password, so this is simply a fresh sign-in code (Supabase "Reset Password")
    'reset_password': ('Emberail: obnovení přístupu',
        page('Obnovení přístupu k účtu Emberail', 'Zapomenuté heslo? Žádné nepotřebuješ 🙂',
             'V Emberailu se přihlašuješ bez hesla — vždycky jen kódem z e-mailu. Tady je tvůj nový kód:',
             code_box('Kód pro přihlášení'),
             'Ve hře dej <b>Více → Uložit postup</b>, zadej tento e-mail a kód.')),
    # confirming a sensitive action (Supabase "Reauthentication")
    'reauthentication': ('Emberail: potvrzovací kód',
        page('Potvrzovací kód pro Emberail', 'Potvrď, že jsi to ty 🔐',
             'Pro dokončení akce ve svém účtu opiš tento kód:',
             code_box('Potvrzovací kód'),
             'Pokud jsi nic nepotvrzoval(a), e-mail ignoruj.')),
    # invite (Supabase "Invite user") — not used by the game, kept on brand
    'invite': ('Pozvánka do hry Emberail 🚂',
        page('Byl(a) jsi pozván(a) do hry Emberail', 'Někdo tě zve na palubu! 🚂',
             'Svět zamrzl a poslední vlak lidstva potřebuje topiče. Klepni na tlačítko a hraj zdarma v prohlížeči i na mobilu.',
             '<table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td style="border-radius:12px;background:#46d38a;"><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:14px 30px;font-size:17px;font-weight:bold;color:#052a16;text-decoration:none;font-family:Arial,Helvetica,sans-serif;">Přijmout pozvánku</a></td></tr></table>',
             'Za vytvoření účtu dostaneš 💎 300 a ⭐ 5.')),
}

if __name__ == '__main__':
    with open(os.path.join(HERE, 'subjects.txt'), 'w') as f:
        for name, (subject, html) in TEMPLATES.items():
            open(os.path.join(HERE, name + '.html'), 'w').write(html)
            f.write(f'{name}: {subject}\n')
    print('ok', len(TEMPLATES))
