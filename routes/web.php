<?php

use Illuminate\Support\Facades\Route;

Route::get('/{any?}', function () {
    if (view()->exists('spa')) {
        return view('spa');
    }

    return view('welcome');
})->where('any', '^(?!api/|storage/|up$).*$');
