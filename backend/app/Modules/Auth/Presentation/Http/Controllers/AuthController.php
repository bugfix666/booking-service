<?php

declare(strict_types=1);

namespace App\Modules\Auth\Presentation\Http\Controllers;

use App\Modules\Auth\Domain\Enums\PrincipalType;
use App\Modules\Auth\Presentation\Http\Requests\AdminRegistrationRequest;
use App\Modules\Auth\Presentation\Http\Requests\ClientLoginRequest;
use App\Modules\Auth\Presentation\Http\Requests\LoginRequest;
use App\Modules\Auth\PublicApi\PrincipalProfileDirectoryInterface;
use App\Shared\Contracts\Account;
use App\Shared\Presentation\Http\ProfilePresenter;
use Illuminate\Contracts\Auth\Factory as AuthFactory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final readonly class AuthController
{
    public function __construct(
        private PrincipalProfileDirectoryInterface $profiles,
        private AuthFactory $auth,
    ) {}

    public function adminRegister(AdminRegistrationRequest $request): JsonResponse
    {
        $data = $request->validated();
        $admin = $this->profiles->registerAdmin(
            $data['firstName'],
            $data['lastName'],
            $data['phone'],
            $data['businessName'] ?? null,
        );

        return $this->login(PrincipalType::Admin, $admin, 201);
    }

    public function adminLogin(LoginRequest $request): JsonResponse
    {
        $admin = $this->profiles->findAdminByPhone($request->validated('phone'));

        return $this->login(PrincipalType::Admin, $admin);
    }

    public function clientLogin(ClientLoginRequest $request): JsonResponse
    {
        $data = $request->validated();
        $client = $this->profiles->findOrCreateClient(
            $data['phone'],
            $data['firstName'] ?? null,
            $data['lastName'] ?? null,
        );

        return $this->login(PrincipalType::Client, $client);
    }

    private function login(PrincipalType $type, Account $account, int $status = 200): JsonResponse
    {
        $this->auth->guard($type->name)->login($account);

        return response()->json(ProfilePresenter::account($account->profile()), $status);
    }

    public function logout(Request $request): JsonResponse
    {
        $this->auth->guard()->logoutCurrentDevice();
        // Keep the other guard signed in when both roles share the browser.
        $request->session()->regenerate(true);

        return response()->json(['message' => 'Вы вышли из аккаунта.']);
    }
}
