<?php

declare(strict_types=1);

namespace Tests\Unit;

use PhpToken;
use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

final class ArchitectureBoundariesTest extends TestCase
{
    public function test_module_dependencies_respect_layer_and_public_api_boundaries(): void
    {
        $root = dirname(__DIR__, 2).'/app/Modules';
        $files = $this->phpFiles($root);
        self::assertNotEmpty($files);
        $violations = [];

        foreach ($files as $path) {
            $relative = str_replace('\\', '/', substr($path, strlen($root) + 1));
            [$module, $layer] = explode('/', $relative, 3);

            foreach ($this->names($path) as $name) {
                $framework = preg_match('~^(Illuminate|Laravel|Symfony)\\\\~', $name);
                $outerLayer = preg_match('~\\\\(Infrastructure|Presentation)\\\\~', $name);
                $domainOuterLayer = preg_match('~\\\\(Application|Infrastructure|Presentation|PublicApi)\\\\~', $name);
                $crossModule = preg_match('~^App\\\\Modules\\\\([^\\\\]+)\\\\([^\\\\]+)~', $name, $reference)
                    && $reference[1] !== $module && $reference[2] !== 'PublicApi';
                $httpPersistence = str_starts_with($relative, $module.'/Presentation/Http/')
                    && (str_contains($name, '\\Infrastructure\\')
                        || str_starts_with($name, 'Illuminate\\Database\\')
                        || $name === 'Illuminate\\Support\\Facades\\DB');

                if (($layer === 'Domain' && ($framework || $domainOuterLayer))
                    || ($layer === 'Application' && ($framework || $outerLayer))
                    || $crossModule || $httpPersistence) {
                    $violations[] = $relative.' -> '.$name;
                }
            }
        }

        self::assertSame([], $violations);
    }

    public function test_shared_code_does_not_depend_on_business_modules(): void
    {
        $root = dirname(__DIR__, 2).'/app/Shared';
        $files = $this->phpFiles($root);
        self::assertNotEmpty($files);

        foreach ($files as $path) {
            foreach ($this->names($path) as $name) {
                self::assertStringStartsNotWith('App\\Modules\\', $name, $path);
            }
        }
    }

    public function test_app_types_follow_psr4_paths(): void
    {
        $root = dirname(__DIR__, 2).'/app';
        $files = $this->phpFiles($root);
        self::assertNotEmpty($files);
        $violations = [];

        foreach ($files as $path) {
            $relative = str_replace('\\', '/', substr($path, strlen($root) + 1));
            $expected = 'App\\'.str_replace('/', '\\', substr($relative, 0, -4));
            $namespace = null;
            $type = null;
            $tokens = PhpToken::tokenize((string) file_get_contents($path));
            foreach ($tokens as $index => $token) {
                if ($token->is(T_NAMESPACE)) {
                    $namespace = $tokens[$index + 2]->text;
                }
                if ($token->is([T_CLASS, T_INTERFACE, T_ENUM, T_TRAIT])
                    && isset($tokens[$index + 2]) && $tokens[$index + 1]->is(T_WHITESPACE)
                    && $tokens[$index + 2]->is(T_STRING)) {
                    $type = $tokens[$index + 2]->text;
                    break;
                }
            }
            if ($namespace.'\\'.$type !== $expected) {
                $violations[] = $relative.' -> '.$namespace.'\\'.$type;
            }
        }

        self::assertSame([], $violations);
    }

    public function test_module_dependencies_do_not_form_cycles(): void
    {
        $root = dirname(__DIR__, 2).'/app/Modules';
        $files = $this->phpFiles($root);
        self::assertNotEmpty($files);
        $graph = [];

        foreach ($files as $path) {
            $relative = str_replace('\\', '/', substr($path, strlen($root) + 1));
            $module = explode('/', $relative, 2)[0];
            $graph[$module] ??= [];
            foreach ($this->names($path) as $name) {
                if (preg_match('~^App\\\\Modules\\\\([^\\\\]+)\\\\~', $name, $reference) && $reference[1] !== $module) {
                    $graph[$module][$reference[1]] = true;
                }
            }
        }

        $visiting = [];
        $visited = [];
        $cycles = [];
        $visit = function (string $module) use (&$visit, &$visiting, &$visited, &$cycles, $graph): void {
            if (isset($visiting[$module])) {
                $cycles[] = implode(' -> ', [...array_keys($visiting), $module]);

                return;
            }
            if (isset($visited[$module])) {
                return;
            }
            $visiting[$module] = true;
            foreach (array_keys($graph[$module] ?? []) as $dependency) {
                $visit($dependency);
            }
            unset($visiting[$module]);
            $visited[$module] = true;
        };
        foreach (array_keys($graph) as $module) {
            $visit($module);
        }

        self::assertSame([], $cycles);
    }

    public function test_controllers_do_not_read_or_validate_raw_input(): void
    {
        $files = $this->phpFiles(dirname(__DIR__, 2).'/app/Modules');
        $controllers = array_values(array_filter($files, static fn (string $path): bool => str_ends_with($path, 'Controller.php')));
        self::assertNotEmpty($controllers);
        $pattern = '/(?:\$(?:request|this)\s*->\s*validate\s*\(|\bValidator\s*::\s*make\s*\(|\$request\s*->\s*(?:all|input|query|getContent|json|integer|string|boolean|collect|only|except)\s*\()/i';

        foreach ($controllers as $path) {
            self::assertDoesNotMatchRegularExpression($pattern, (string) file_get_contents($path), $path);
        }
    }

    public function test_domain_and_application_layers_do_not_depend_on_framework_or_infrastructure(): void
    {
        $modules = dirname(__DIR__, 2).'/app/Modules';

        foreach (['Auth', 'Booking'] as $module) {
            $moduleRoot = $modules.'/'.$module;
            $otherModule = $module === 'Auth' ? 'Booking' : 'Auth';

            foreach ($this->phpFiles($moduleRoot.'/Domain') as $path) {
                $source = (string) file_get_contents($path);
                self::assertStringNotContainsString('Illuminate\\', $source, $path);
                self::assertStringNotContainsString('Laravel\\', $source, $path);
                self::assertStringNotContainsString('App\\Modules\\'.$otherModule.'\\', $source, $path);
            }

            foreach ($this->phpFiles($moduleRoot.'/Application') as $path) {
                $source = (string) file_get_contents($path);
                self::assertStringNotContainsString('Illuminate\\', $source, $path);
                self::assertStringNotContainsString('Laravel\\', $source, $path);
                self::assertStringNotContainsString('App\\Modules\\'.$module.'\\Infrastructure\\', $source, $path);
                self::assertStringNotContainsString('App\\Modules\\'.$module.'\\Presentation\\', $source, $path);
                self::assertDoesNotMatchRegularExpression('/(?<![\w>])(?:now|time)\s*\(/', $source, $path);
            }
        }
    }

    public function test_auth_and_booking_modules_depend_on_each_other_only_through_the_public_contract(): void
    {
        $modules = dirname(__DIR__, 2).'/app/Modules';

        foreach ($this->phpFiles($modules.'/Auth') as $path) {
            $source = (string) file_get_contents($path);
            self::assertStringNotContainsString('App\\Modules\\Booking', $source, $path);
        }

        foreach ($this->phpFiles($modules.'/Booking') as $path) {
            $source = (string) file_get_contents($path);
            if (! str_contains($source, 'App\\Modules\\Auth')) {
                continue;
            }

            $normalizedPath = str_replace('\\', '/', $path);
            $isIntegration = str_contains($normalizedPath, '/Infrastructure/Integration/');
            $isProvider = str_ends_with($normalizedPath, '/Providers/BookingServiceProvider.php');
            self::assertTrue($isIntegration || $isProvider, $path);
            self::assertDoesNotMatchRegularExpression(
                '~App\\\\Modules\\\\Auth\\\\(?!PublicApi\\\\)~',
                $source,
                $path,
            );
        }
    }

    public function test_http_controllers_do_not_call_framework_facades_or_validate_raw_requests(): void
    {
        foreach (['Booking', 'Auth'] as $module) {
            $root = dirname(__DIR__, 2).'/app/Modules/'.$module.'/Presentation/Http/Controllers';

            foreach ($this->phpFiles($root) as $path) {
                $source = (string) file_get_contents($path);
                self::assertDoesNotMatchRegularExpression('/DB::|Http::|Log::|->validate\s*\(/', $source, $path);
                self::assertStringNotContainsString('Application\\Ports\\', $source, $path);
            }
        }
    }

    public function test_booking_controllers_delegate_response_mapping(): void
    {
        $root = dirname(__DIR__, 2).'/app/Modules/Booking/Presentation/Http/Controllers';

        foreach ($this->phpFiles($root) as $path) {
            self::assertStringContainsString('BookingPresenter::', (string) file_get_contents($path), $path);
        }
    }

    /** @return list<string> */
    private function phpFiles(string $root): array
    {
        if (! is_dir($root)) {
            return [];
        }

        $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root));
        $paths = [];

        foreach ($files as $file) {
            if ($file->isFile() && $file->getExtension() === 'php') {
                $paths[] = $file->getPathname();
            }
        }

        return $paths;
    }

    /** @return list<string> */
    private function names(string $path): array
    {
        $names = [];
        foreach (PhpToken::tokenize((string) file_get_contents($path)) as $token) {
            if ($token->is([T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED])) {
                $names[] = ltrim($token->text, '\\');
            }
        }

        return $names;
    }
}
