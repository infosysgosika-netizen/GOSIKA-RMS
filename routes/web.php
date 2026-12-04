<?php

use Illuminate\Support\Facades\Route;

Route::get('/password/reset/{token}', function () {
    if (view()->exists('spa')) {
        return view('spa');
    }

    return view('welcome');
})->name('password.reset');

Route::get('/{any?}', function () {
    if (view()->exists('spa')) {
        return view('spa');
    }

    return view('welcome');
})->where('any', '^(?!api/|storage/|up$).*$');
