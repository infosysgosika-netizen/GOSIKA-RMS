<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $subjectLine }}</title>
</head>
<body style="margin:0;background:#f5f5f2;color:#25332c;font-family:Arial,sans-serif">
<div style="max-width:640px;margin:32px auto;padding:0 16px">
    <div style="overflow:hidden;border:1px solid #e6e8e4;border-radius:16px;background:#fff">
        <div style="padding:24px 28px;background:#183c30;text-align:center">
            @if ($logoUrl)
                <img src="{{ $logoUrl }}" alt="GOSIKA" style="max-width:180px;max-height:56px">
            @else
                <strong style="color:#fff;font-size:20px;letter-spacing:1px">GOSIKA RMS</strong>
            @endif
        </div>
        <div style="padding:32px 28px">
            <h1 style="margin:0 0 18px;font-size:24px;line-height:1.3">{{ $heading }}</h1>
            <div style="font-size:15px;line-height:1.7;color:#526058">{!! $bodyHtml !!}</div>

            @if ($details)
                <table role="presentation" style="width:100%;margin:24px 0;border-collapse:collapse;font-size:14px">
                    @foreach ($details as $label => $value)
                        <tr>
                            <td style="padding:8px 0;color:#6b746e">{{ $label }}</td>
                            <td style="padding:8px 0;text-align:right;font-weight:600">{{ $value }}</td>
                        </tr>
                    @endforeach
                </table>
            @endif

            @if ($items)
                <table role="presentation" style="width:100%;margin:20px 0;border-collapse:collapse;font-size:13px">
                    <thead>
                    <tr style="border-bottom:1px solid #e6e8e4;text-align:left">
                        <th style="padding:8px 4px">Item</th>
                        <th style="padding:8px 4px;text-align:right">Qty</th>
                        <th style="padding:8px 4px;text-align:right">Total</th>
                    </tr>
                    </thead>
                    <tbody>
                    @foreach ($items as $item)
                        <tr style="border-bottom:1px solid #f0f1ee">
                            <td style="padding:9px 4px">{{ $item['name'] }}</td>
                            <td style="padding:9px 4px;text-align:right">{{ $item['quantity'] }}</td>
                            <td style="padding:9px 4px;text-align:right">{{ $item['total'] }}</td>
                        </tr>
                    @endforeach
                    </tbody>
                </table>
            @endif

            @if ($actionUrl)
                <p style="margin:28px 0 4px">
                    <a href="{{ $actionUrl }}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#d83b25;color:#fff;text-decoration:none;font-weight:700">
                        {{ $actionLabel }}
                    </a>
                </p>
            @endif
        </div>
    </div>
    <p style="margin:16px 0;text-align:center;color:#8a928d;font-size:12px">This is an automated transactional email from GOSIKA RMS.</p>
</div>
</body>
</html>
