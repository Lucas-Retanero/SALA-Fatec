<?php
namespace App\Services;

/**
 * O visual dos e-mails, com a cara do sistema. Usa tabelas e estilos na própria
 * tag porque é o que os leitores de e-mail respeitam; sem imagens externas, para
 * aparecer inteiro mesmo com elas bloqueadas.
 */
class EmailModelo
{
    private const FONTE = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

    /** @return array{html: string, text: string} */
    public static function montar(string $nome, string $titulo, string $texto, string $botao, string $link, string $aviso, string $rodape): array
    {
        $h = fn (string $v) => htmlspecialchars($v, ENT_QUOTES);
        $f = self::FONTE;
        $primeiro = explode(' ', trim($nome))[0];

        $html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">'
            . '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">'
            . '<title>' . $h($titulo) . '</title></head>'
            . '<body style="margin:0;padding:0;background:#f1eeef;">'
            // Trecho que aparece na lista da caixa de entrada.
            . '<div style="display:none;max-height:0;overflow:hidden;">' . $h($texto) . '</div>'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1eeef;"><tr><td align="center" style="padding:28px 12px;">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fbf9fa;border:1px solid #e2dcde;border-radius:14px;overflow:hidden;">'

            // Marca
            . '<tr><td style="background:#a83244;padding:22px 28px;">'
            . '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" style="' . $f . 'color:#ffffff;">'
            . '<div style="font-size:30px;font-weight:800;line-height:30px;letter-spacing:-0.5px;">Fatec</div>'
            . '<div style="font-size:12px;font-weight:700;line-height:16px;letter-spacing:2px;">&#8212;&nbsp;SALA&nbsp;&#8212;</div>'
            . '</td></tr></table></td></tr>'
            // As cores dos andares, como nas salas do sistema.
            . '<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
            . '<td width="34%" height="5" style="background:#3f7257;font-size:0;line-height:0;">&nbsp;</td>'
            . '<td width="33%" height="5" style="background:#45668c;font-size:0;line-height:0;">&nbsp;</td>'
            . '<td width="33%" height="5" style="background:#684a72;font-size:0;line-height:0;">&nbsp;</td>'
            . '</tr></table></td></tr>'

            // Conteúdo
            . '<tr><td style="padding:30px 28px 26px;' . $f . 'color:#2b2628;">'
            . '<h1 style="margin:0 0 10px;font-size:23px;line-height:30px;font-weight:800;">' . $h($titulo) . '</h1>'
            . '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="40" height="4" style="background:#a83244;border-radius:2px;font-size:0;line-height:0;">&nbsp;</td></tr></table>'
            . '<p style="margin:20px 0 12px;font-size:15px;line-height:23px;">Olá, ' . $h($primeiro) . '!</p>'
            . '<p style="margin:0;font-size:15px;line-height:23px;">' . $h($texto) . '</p>'
            . '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0;"><tr><td style="background:#a83244;border-radius:9px;">'
            . '<a href="' . $h($link) . '" style="display:inline-block;padding:14px 26px;' . $f . 'font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">' . $h($botao) . '</a>'
            . '</td></tr></table>'
            . '<p style="margin:0 0 18px;font-size:13px;line-height:20px;color:#6a6265;">' . $h($aviso) . '</p>'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#f6e9ec;border-radius:9px;padding:13px 16px;' . $f . '">'
            . '<div style="font-size:12px;line-height:18px;color:#6a6265;margin-bottom:4px;">Se o botão não funcionar, copie e cole este endereço no navegador:</div>'
            . '<a href="' . $h($link) . '" style="font-size:12px;line-height:18px;color:#8f2434;word-break:break-all;">' . $h($link) . '</a>'
            . '</td></tr></table></td></tr>'

            // Rodapé
            . '<tr><td style="background:#f6f3f4;border-top:1px solid #e2dcde;padding:18px 28px 22px;' . $f . '">'
            . '<p style="margin:0 0 14px;font-size:12px;line-height:18px;color:#6a6265;">' . $h($rodape) . '</p>'
            . '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="3" style="background:#a83244;font-size:0;">&nbsp;</td>'
            . '<td style="padding-left:10px;' . $f . 'font-size:12px;line-height:17px;color:#2b2628;"><strong>Fatec Itaquera</strong><br><span style="color:#6a6265;">Centro Paula Souza</span></td></tr></table>'
            . '</td></tr></table></td></tr></table></body></html>';

        $text = "Olá, $primeiro!\n\n$titulo\n\n$texto\n\n$botao:\n$link\n\n$aviso\n\n$rodape\n\nFatec SALA, Fatec Itaquera, Centro Paula Souza";

        return ['html' => $html, 'text' => $text];
    }
}
