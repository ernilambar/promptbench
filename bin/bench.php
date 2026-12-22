<?php
/**
 * CLI: run test cases against any OpenAI-compatible endpoint and auto-score exact-match cases.
 *
 * Usage: php bin/bench.php [--base-url=URL] [--api-key-env=NAME] <model> [<model>...]
 * Run with --help for all options, output format and exit codes.
 *
 * @package Nilambar\Promptbench
 */

// phpcs:disable WordPress.WP.AlternativeFunctions, WordPress.Security.EscapeOutput.OutputNotEscaped -- Standalone CLI script, WordPress is not loaded.

if ( 'cli' !== PHP_SAPI ) {
	exit;
}

define( 'ABSPATH', '/' );

/**
 * Stub for WordPress translation function used by case files.
 *
 * @since 1.0.3
 *
 * @param string $text Text.
 * @return string
 */
function __( string $text ): string {
	return $text;
}

/**
 * Normalize a response for comparison; re-encodes valid JSON to ignore whitespace.
 *
 * @since 1.0.3
 *
 * @param string $value Raw value.
 * @return string
 */
function promptbench_bench_normalize( string $value ): string {
	$value   = trim( $value );
	$decoded = json_decode( $value, true );

	return ( null !== $decoded || 'null' === $value ) ? (string) json_encode( $decoded ) : $value;
}

$promptbench_usage = "Usage: php bin/bench.php [--base-url=URL] [--api-key-env=NAME] <model> [<model>...]\n";

$promptbench_help = $promptbench_usage . <<<'HELP'

Run every case in cases/*.php against one or more models on an OpenAI-compatible
chat completions endpoint, auto-score exact-match cases, and write a Markdown report.

Arguments:
  <model>               Model ID as the endpoint expects it. Repeat to compare models.

Options:
  --base-url=URL        API base URL; /chat/completions is appended.
                        Default: http://localhost:11434/v1 (Ollama).
                        LM Studio: http://localhost:1234/v1
                        OpenCode Go: https://opencode.ai/zen/go/v1 (adds x-opencode-session header)
  --api-key-env=NAME    Name of the environment variable holding the API key, sent as
                        "Authorization: Bearer <key>". Omit for local servers. The key is
                        never printed or accepted on the command line.
  --help, -h            Show this help and exit.
  --version, -v         Show the version and exit.

Examples:
  php bin/bench.php gemma4:e2b-it-qat
  php bin/bench.php gemma4:e2b-it-qat qwen3:4b
  php bin/bench.php --base-url=https://api.deepseek.com/v1 --api-key-env=DEEPSEEK_API_KEY deepseek-chat

Scoring:
  PASS/FAIL  Exact-match cases: response compared to expected_value (JSON is compared
             after normalizing whitespace). Temperature 0.
  MANUAL     Open-ended cases: grade by hand against the "expected" text in the report.
             Temperature 0.2.

Output:
  stdout     One block per case: "### <model> | <case> | <status> | <n> tok/s", then the response.
  Report     .bench-reports/<YYYY-MM-DD_HH-MM-SS>_<models>.md (local time, gitignored), with
             summary, per-case grid, expected text and full responses. Path printed last.
  tok/s      Wall-clock: completion tokens / request time, including prompt processing
             and network. Compare only runs against the same endpoint.

Exit codes:
  0  Run completed (failed cases do not change the exit code).
  1  Bad arguments, missing API key variable, or endpoint unreachable.

HELP;

$promptbench_base_url = 'http://localhost:11434/v1';
$promptbench_key_env  = '';
$promptbench_models   = [];

foreach ( array_slice( $argv, 1 ) as $promptbench_arg ) {
	if ( in_array( $promptbench_arg, [ '--help', '-h' ], true ) ) {
		echo $promptbench_help;
		exit( 0 );
	} elseif ( in_array( $promptbench_arg, [ '--version', '-v' ], true ) ) {
		// Version comes from the plugin header; WordPress is not loaded.
		preg_match( '/^\s*\*\s*Version:\s*(\S+)/m', (string) file_get_contents( dirname( __DIR__ ) . '/promptbench.php' ), $promptbench_match );
		echo 'promptbench bench ' . ( $promptbench_match[1] ?? 'unknown' ) . "\n";
		exit( 0 );
	} elseif ( str_starts_with( $promptbench_arg, '--base-url=' ) ) {
		$promptbench_base_url = rtrim( substr( $promptbench_arg, 11 ), '/' );
	} elseif ( str_starts_with( $promptbench_arg, '--api-key-env=' ) ) {
		$promptbench_key_env = substr( $promptbench_arg, 14 );
	} elseif ( str_starts_with( $promptbench_arg, '-' ) ) {
		fwrite( STDERR, "Unknown option: {$promptbench_arg}\n{$promptbench_usage}Run with --help for details.\n" );
		exit( 1 );
	} else {
		$promptbench_models[] = $promptbench_arg;
	}
}

if ( [] === $promptbench_models ) {
	fwrite( STDERR, $promptbench_usage . "Run with --help for details.\n" );
	exit( 1 );
}

$promptbench_url     = $promptbench_base_url . '/chat/completions';
$promptbench_headers = [ 'Content-Type: application/json' ];

if ( '' !== $promptbench_key_env ) {
	$promptbench_key = (string) getenv( $promptbench_key_env );

	if ( '' === $promptbench_key ) {
		fwrite( STDERR, "{$promptbench_key_env} is not set.\n" );
		exit( 1 );
	}

	$promptbench_headers[] = 'Authorization: Bearer ' . $promptbench_key;
}

$promptbench_host     = (string) parse_url( $promptbench_base_url, PHP_URL_HOST );
$promptbench_opencode = 'opencode.ai' === $promptbench_host || str_ends_with( $promptbench_host, '.opencode.ai' );

$promptbench_files   = glob( dirname( __DIR__ ) . '/cases/*.php' );
$promptbench_results = [];

foreach ( $promptbench_models as $promptbench_model ) {
	foreach ( $promptbench_files as $promptbench_file ) {
		$promptbench_case = require $promptbench_file;

		if ( '' === $promptbench_case['user'] ) {
			continue;
		}

		$promptbench_messages = [];

		if ( '' !== $promptbench_case['system'] ) {
			$promptbench_messages[] = [
				'role'    => 'system',
				'content' => $promptbench_case['system'],
			];
		}

		$promptbench_messages[] = [
			'role'    => 'user',
			'content' => $promptbench_case['user'],
		];

		// Match plugin temperatures: 0 for exact-match cases, 0.2 otherwise.
		$promptbench_body = json_encode(
			[
				'model'       => $promptbench_model,
				'messages'    => $promptbench_messages,
				'stream'      => false,
				'temperature' => $promptbench_case['exact_match'] ? 0.0 : 0.2,
			]
		);

		$promptbench_ch = curl_init( $promptbench_url );
		curl_setopt_array(
			$promptbench_ch,
			[
				CURLOPT_POST           => true,
				CURLOPT_POSTFIELDS     => $promptbench_body,
				CURLOPT_RETURNTRANSFER => true,
				// OpenCode wants a stable session ID per conversation; each case is its own conversation.
				CURLOPT_HTTPHEADER     => $promptbench_opencode ? array_merge( $promptbench_headers, [ 'x-opencode-session: ' . bin2hex( random_bytes( 16 ) ) ] ) : $promptbench_headers,
			]
		);

		$promptbench_start   = microtime( true );
		$promptbench_raw     = curl_exec( $promptbench_ch );
		$promptbench_elapsed = microtime( true ) - $promptbench_start;

		if ( false === $promptbench_raw ) {
			fwrite( STDERR, "Cannot reach {$promptbench_url}: " . curl_error( $promptbench_ch ) . "\n" );
			exit( 1 );
		}

		$promptbench_result   = json_decode( $promptbench_raw, true );
		$promptbench_error    = $promptbench_result['error'] ?? '';
		$promptbench_response = $promptbench_result['choices'][0]['message']['content'] ?? ( is_array( $promptbench_error ) ? ( $promptbench_error['message'] ?? '' ) : $promptbench_error );

		// Wall-clock rate; includes prompt processing, so lower than pure generation speed.
		$promptbench_tps = $promptbench_elapsed > 0 ? (int) round( ( $promptbench_result['usage']['completion_tokens'] ?? 0 ) / $promptbench_elapsed ) : 0;

		if ( $promptbench_case['exact_match'] ) {
			$promptbench_status = promptbench_bench_normalize( $promptbench_response ) === promptbench_bench_normalize( $promptbench_case['expected_value'] ) ? 'PASS' : 'FAIL';
		} else {
			$promptbench_status = 'MANUAL';
		}

		$promptbench_case_id = basename( $promptbench_file, '.php' );

		$promptbench_results[ $promptbench_model ][ $promptbench_case_id ] = [
			'status'   => $promptbench_status,
			'tps'      => $promptbench_tps,
			'expected' => $promptbench_case['expected'],
			'response' => $promptbench_response,
		];

		printf( "### %s | %s | %s | %d tok/s\n%s\n\n", $promptbench_model, $promptbench_case_id, $promptbench_status, $promptbench_tps, $promptbench_response );
	}
}

// Markdown report: summary, per-case status grid, then full responses for manual grading.
// Use the machine's timezone (from /etc/localtime), not php.ini's, so names match the local clock.
$promptbench_tz_link = is_link( '/etc/localtime' ) ? (string) readlink( '/etc/localtime' ) : '';
$promptbench_tz_name = (string) preg_replace( '#^.*zoneinfo/#', '', $promptbench_tz_link );
$promptbench_tz      = in_array( $promptbench_tz_name, DateTimeZone::listIdentifiers(), true ) ? new DateTimeZone( $promptbench_tz_name ) : null;
$promptbench_now     = new DateTimeImmutable( 'now', $promptbench_tz );
$promptbench_md      = "# Bench report\n\n";
$promptbench_md     .= '- Date: ' . $promptbench_now->format( 'Y-m-d H:i:s T' ) . "\n";
$promptbench_md     .= "- Base URL: {$promptbench_base_url}\n";
$promptbench_md     .= '- Models: ' . implode( ', ', $promptbench_models ) . "\n\n";
$promptbench_md     .= "## Summary\n\n| Model | Pass | Fail | Manual | Avg tok/s |\n|---|---|---|---|---|\n";

foreach ( $promptbench_results as $promptbench_model => $promptbench_rows ) {
	$promptbench_counts = array_count_values( array_column( $promptbench_rows, 'status' ) );
	$promptbench_avg    = (int) round( array_sum( array_column( $promptbench_rows, 'tps' ) ) / max( 1, count( $promptbench_rows ) ) );
	$promptbench_md    .= sprintf( "| %s | %d | %d | %d | %d |\n", $promptbench_model, $promptbench_counts['PASS'] ?? 0, $promptbench_counts['FAIL'] ?? 0, $promptbench_counts['MANUAL'] ?? 0, $promptbench_avg );
}

$promptbench_md .= "\n## Results\n\n| Case | " . implode( ' | ', $promptbench_models ) . " |\n|---|" . str_repeat( '---|', count( $promptbench_models ) ) . "\n";

foreach ( array_keys( reset( $promptbench_results ) ) as $promptbench_case_id ) {
	$promptbench_md .= "| {$promptbench_case_id} | " . implode( ' | ', array_map( fn( $m ) => $promptbench_results[ $m ][ $promptbench_case_id ]['status'], $promptbench_models ) ) . " |\n";
}

$promptbench_md .= "\n## Responses\n";

foreach ( $promptbench_results as $promptbench_model => $promptbench_rows ) {
	foreach ( $promptbench_rows as $promptbench_case_id => $promptbench_row ) {
		$promptbench_md .= "\n### {$promptbench_model} / {$promptbench_case_id} — {$promptbench_row['status']}, {$promptbench_row['tps']} tok/s\n\n";
		$promptbench_md .= '> ' . str_replace( "\n", "\n> ", $promptbench_row['expected'] ) . "\n\n";
		$promptbench_md .= "~~~~\n{$promptbench_row['response']}\n~~~~\n";
	}
}

$promptbench_dir = dirname( __DIR__ ) . '/.bench-reports';

if ( ! is_dir( $promptbench_dir ) ) {
	mkdir( $promptbench_dir, 0755, true );
}

// Readable name: local date_time_models, e.g. 2026-12-22_10-48-15_gemma4-e2b-it-qat_vs_deepseek-chat.md.
$promptbench_slugs = array_map( fn( $m ) => trim( (string) preg_replace( '/[^a-z0-9.]+/', '-', strtolower( $m ) ), '-' ), $promptbench_models );
$promptbench_label = implode( '_vs_', array_unique( $promptbench_slugs ) );

if ( count( $promptbench_slugs ) > 3 || strlen( $promptbench_label ) > 80 ) {
	$promptbench_label = count( $promptbench_slugs ) . '-models';
}

$promptbench_report = $promptbench_dir . '/' . $promptbench_now->format( 'Y-m-d_H-i-s' ) . '_' . $promptbench_label . '.md';
file_put_contents( $promptbench_report, $promptbench_md );

echo "Report: {$promptbench_report}\n";
