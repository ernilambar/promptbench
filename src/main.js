import './main.css';

( function () {
	const btn = document.getElementById( 'promptbench-submit' );
	const select = document.getElementById( 'promptbench-provider' );
	const modelSelect = document.getElementById( 'promptbench-model' );
	if ( ! btn ) return;

	const providerModels = promptbenchData.providerModels;
	const modelStorageKey = 'promptbench_model';

	function getSavedModels() {
		try {
			return JSON.parse( localStorage.getItem( modelStorageKey ) ) || {};
		} catch ( err ) {
			return {};
		}
	}

	function setSavedModel( providerId, modelId ) {
		const models = getSavedModels();
		models[ providerId ] = modelId;
		localStorage.setItem( modelStorageKey, JSON.stringify( models ) );
	}

	const testCases = promptbenchData.testCases;
	const testCasePills = document.getElementById( 'promptbench-testcase' );
	const systemPromptTextarea = document.getElementById(
		'promptbench-system-prompt'
	);
	const promptTextarea = document.getElementById( 'promptbench-prompt' );
	const expectedEl = document.getElementById( 'promptbench-expected' );
	const expectedWrap = document.getElementById( 'promptbench-expected-wrap' );
	const outputEl = document.getElementById( 'promptbench-output' );
	const metaEl = document.getElementById( 'promptbench-meta' );
	const promptDebugEl = document.getElementById( 'promptbench-prompt-debug' );
	const runAllBtn = document.getElementById( 'promptbench-run-all' );
	const runAllResultsEl = document.getElementById(
		'promptbench-runall-results'
	);
	const runAllProgressEl = document.getElementById(
		'promptbench-runall-progress'
	);

	function resetOutputPanels() {
		outputEl.style.display = 'none';
		outputEl.className = '';
		metaEl.className = 'is-empty';
		metaEl.innerHTML = '';
		promptDebugEl.style.display = 'none';
		if ( runAllResultsEl ) {
			runAllResultsEl.style.display = 'none';
			runAllResultsEl.innerHTML = '';
		}
		if ( runAllProgressEl ) {
			runAllProgressEl.textContent = '';
		}
	}

	const activePill = testCasePills
		? testCasePills.querySelector( '.promptbench-pill.is-active' )
		: null;
	let currentTestCaseId = activePill ? activePill.dataset.testcase : null;
	let currentTestCase = currentTestCaseId
		? testCases[ currentTestCaseId ]
		: null;

	if ( testCasePills ) {
		testCasePills.addEventListener( 'click', function ( e ) {
			const pill = e.target.closest( '.promptbench-pill' );
			if ( ! pill ) return;
			const testCase = testCases[ pill.dataset.testcase ];
			if ( ! testCase ) return;
			testCasePills
				.querySelectorAll( '.promptbench-pill' )
				.forEach( function ( p ) {
					p.classList.toggle( 'is-active', p === pill );
				} );
			systemPromptTextarea.value = testCase.system;
			promptTextarea.value = testCase.user;
			expectedEl.textContent = testCase.expected;
			if ( expectedWrap ) {
				expectedWrap.style.display = testCase.expected ? '' : 'none';
			}
			currentTestCaseId = pill.dataset.testcase;
			currentTestCase = testCase;

			resetOutputPanels();
		} );
	}

	const expandBtn = document.getElementById( 'promptbench-testcase-expand' );
	if ( expandBtn && testCasePills ) {
		expandBtn.addEventListener( 'click', function () {
			testCasePills.classList.add( 'is-expanded' );
			expandBtn.style.display = 'none';
		} );
	}

	function deepEqual( a, b ) {
		if ( a === b ) return true;
		if ( Array.isArray( a ) || Array.isArray( b ) ) {
			if (
				! Array.isArray( a ) ||
				! Array.isArray( b ) ||
				a.length !== b.length
			)
				return false;
			return a.every( function ( v, i ) {
				return deepEqual( v, b[ i ] );
			} );
		}
		if ( a && b && typeof a === 'object' && typeof b === 'object' ) {
			const aKeys = Object.keys( a ),
				bKeys = Object.keys( b );
			if ( aKeys.length !== bKeys.length ) return false;
			return aKeys.every( function ( k ) {
				return (
					Object.prototype.hasOwnProperty.call( b, k ) &&
					deepEqual( a[ k ], b[ k ] )
				);
			} );
		}
		return false;
	}

	function valuesMatch( output, expected ) {
		const o = ( output || '' ).trim();
		const e = ( expected || '' ).trim();
		try {
			return deepEqual( JSON.parse( o ), JSON.parse( e ) );
		} catch ( err ) {
			return o === e;
		}
	}

	function populateModels( providerId ) {
		const info = providerModels[ providerId ] || {};
		const models = info.models || [];
		modelSelect.innerHTML = '';
		const placeholder = document.createElement( 'option' );
		placeholder.value = '';
		placeholder.text = promptbenchData.selectOption;
		modelSelect.appendChild( placeholder );
		models.forEach( function ( m ) {
			const opt = document.createElement( 'option' );
			opt.value = m.id;
			opt.text = m.name !== m.id ? m.name + ' (' + m.id + ')' : m.id;
			modelSelect.appendChild( opt );
		} );

		const savedModel = getSavedModels()[ providerId ];
		if (
			savedModel &&
			modelSelect.querySelector( 'option[value="' + savedModel + '"]' )
		) {
			modelSelect.value = savedModel;
		}
	}

	const storageKey = 'promptbench_provider';
	const saved = localStorage.getItem( storageKey );
	if ( saved && select.querySelector( 'option[value="' + saved + '"]' ) ) {
		select.value = saved;
	}
	populateModels( select.value );

	select.addEventListener( 'change', function () {
		localStorage.setItem( storageKey, select.value );
		populateModels( select.value );
	} );

	modelSelect.addEventListener( 'change', function () {
		setSavedModel( select.value, modelSelect.value );
	} );

	function buildMetaLines( meta ) {
		if ( ! meta ) return [];
		const lines = [];

		if ( meta.provider ) {
			const p = meta.provider;
			const name = p.name || p.id || '';
			const type = p.type || '';
			lines.push(
				'Provider: ' +
					( name && type ? name + ' · ' + type : name || p.id || '' )
			);
		}

		if ( meta.model ) {
			const m = meta.model;
			const mId = m.id || '';
			const mName = m.name || '';
			if ( mName && mId && mName !== mId ) {
				lines.push( 'Model: ' + mName + ' (' + mId + ')' );
			} else {
				lines.push( 'Model: ' + ( mName || mId ) );
			}
		}

		if ( meta.token_usage ) {
			const t = meta.token_usage,
				parts = [];
			if ( t.promptTokens != null )
				parts.push( 'Prompt: ' + t.promptTokens );
			if ( t.completionTokens != null )
				parts.push( 'Completion: ' + t.completionTokens );
			if ( t.totalTokens != null )
				parts.push( 'Total: ' + t.totalTokens );
			if ( t.thoughtTokens != null )
				parts.push( 'Thought: ' + t.thoughtTokens );
			if ( parts.length ) lines.push( 'Tokens — ' + parts.join( ' · ' ) );
		}

		return lines.filter( Boolean );
	}

	btn.addEventListener( 'click', function () {
		const provider = document.getElementById(
			'promptbench-provider'
		).value;
		const system = document
			.getElementById( 'promptbench-system-prompt' )
			.value.trim();
		const prompt = document
			.getElementById( 'promptbench-prompt' )
			.value.trim();
		const output = document.getElementById( 'promptbench-output' );
		const metaEl = document.getElementById( 'promptbench-meta' );
		const promptDebug = document.getElementById(
			'promptbench-prompt-debug'
		);
		const spinner = document.getElementById( 'promptbench-spinner' );

		if ( ! prompt ) return;

		btn.disabled = true;
		spinner.style.display = 'inline-block';
		spinner.classList.add( 'is-active' );
		resetOutputPanels();

		const body = new FormData();
		body.append( 'action', 'promptbench_prompt' );
		body.append( 'nonce', promptbenchData.nonce );
		body.append( 'provider', provider );
		body.append( 'model', modelSelect.value );
		body.append( 'system', system );
		body.append( 'prompt', prompt );
		body.append(
			'exact_match',
			currentTestCase && currentTestCase.exact_match ? '1' : ''
		);
		body.append(
			'omit_temperature',
			currentTestCaseId === 'custom_prompt' ? '1' : ''
		);

		fetch( promptbenchData.ajaxUrl, { method: 'POST', body: body } )
			.then( function ( r ) {
				return r.json();
			} )
			.then( function ( res ) {
				output.style.display = 'block';
				if ( res.success ) {
					output.className = '';
					output.textContent = res.data.output;
					if ( currentTestCase && currentTestCase.exact_match ) {
						output.classList.add(
							valuesMatch(
								res.data.output,
								currentTestCase.expected_value
							)
								? 'is-match'
								: 'is-mismatch'
						);
					}
					const lines = buildMetaLines( res.data.meta );
					if ( lines.length ) {
						lines.forEach( function ( line ) {
							const div = document.createElement( 'div' );
							div.textContent = line;
							metaEl.appendChild( div );
						} );
						metaEl.className = '';
					}
					if ( res.data.debug ) {
						document.querySelector(
							'#apd-system .apd-value'
						).textContent = res.data.debug.system || '(none)';
						document.querySelector(
							'#apd-user .apd-value'
						).textContent = res.data.debug.prompt || '';
						document.querySelector(
							'#apd-raw .apd-value'
						).textContent = res.data.debug.raw
							? JSON.stringify( res.data.debug.raw, null, 2 )
							: '(empty)';
						promptDebug.style.display = 'block';
					}
				} else {
					output.className = 'is-error';
					output.textContent =
						res.data || promptbenchData.errorGeneric;
				}
			} )
			.catch( function () {
				output.style.display = 'block';
				output.className = 'is-error';
				output.textContent = promptbenchData.requestFailed;
			} )
			.finally( function () {
				btn.disabled = false;
				spinner.style.display = '';
				spinner.classList.remove( 'is-active' );
			} );
	} );

	function runSingleTest( id, testCase, provider, model ) {
		const expected = testCase.exact_match
			? testCase.expected_value
			: testCase.expected;
		const body = new FormData();
		body.append( 'action', 'promptbench_prompt' );
		body.append( 'nonce', promptbenchData.nonce );
		body.append( 'provider', provider );
		body.append( 'model', model );
		body.append( 'system', testCase.system || '' );
		body.append( 'prompt', testCase.user || '' );
		body.append( 'exact_match', testCase.exact_match ? '1' : '' );
		body.append( 'omit_temperature', id === 'custom_prompt' ? '1' : '' );

		return fetch( promptbenchData.ajaxUrl, { method: 'POST', body: body } )
			.then( function ( r ) {
				return r.json();
			} )
			.then( function ( res ) {
				if ( ! res.success ) {
					return {
						id: id,
						label: testCase.label,
						status: 'error',
						output: res.data || promptbenchData.errorGeneric,
						expected: expected,
					};
				}
				if ( testCase.exact_match ) {
					return {
						id: id,
						label: testCase.label,
						status: valuesMatch(
							res.data.output,
							testCase.expected_value
						)
							? 'pass'
							: 'fail',
						output: res.data.output,
						expected: expected,
					};
				}
				return {
					id: id,
					label: testCase.label,
					status: 'done',
					output: res.data.output,
					expected: expected,
				};
			} )
			.catch( function () {
				return {
					id: id,
					label: testCase.label,
					status: 'error',
					output: promptbenchData.requestFailed,
					expected: expected,
				};
			} );
	}

	function buildRunAllColumn( colLabel, value ) {
		const col = document.createElement( 'div' );
		col.className = 'promptbench-runall-col';

		const label = document.createElement( 'div' );
		label.className = 'promptbench-runall-col-label';
		label.textContent = colLabel;

		const val = document.createElement( 'div' );
		val.className = 'promptbench-runall-col-value';
		val.textContent = value;

		col.appendChild( label );
		col.appendChild( val );

		return col;
	}

	function renderRunAllResults( results ) {
		runAllResultsEl.innerHTML = '';

		const scored = results.filter( function ( r ) {
			return r.status === 'pass' || r.status === 'fail';
		} );
		const passed = scored.filter( function ( r ) {
			return r.status === 'pass';
		} ).length;
		const errors = results.filter( function ( r ) {
			return r.status === 'error';
		} ).length;

		const badgeLabels = {
			pass: 'Pass',
			fail: 'Fail',
			error: 'Error',
			done: 'Done',
		};

		const summary = document.createElement( 'div' );
		summary.className = 'promptbench-runall-summary';
		summary.textContent =
			passed +
			'/' +
			scored.length +
			' exact-match passed · ' +
			results.length +
			' total · ' +
			errors +
			' errors';
		runAllResultsEl.appendChild( summary );

		results.forEach( function ( r ) {
			const row = document.createElement( 'div' );
			row.className = 'promptbench-runall-row is-' + r.status;

			const label = document.createElement( 'div' );
			label.className = 'promptbench-runall-label';

			const labelText = document.createElement( 'span' );
			labelText.textContent = r.label;
			label.appendChild( labelText );

			const badge = document.createElement( 'span' );
			badge.className = 'promptbench-runall-badge';
			badge.textContent = badgeLabels[ r.status ] || r.status;
			label.appendChild( badge );

			const columns = document.createElement( 'div' );
			columns.className = 'promptbench-runall-columns';
			columns.appendChild( buildRunAllColumn( 'Output', r.output ) );
			columns.appendChild(
				buildRunAllColumn( 'Expected', r.expected || '—' )
			);

			row.appendChild( label );
			row.appendChild( columns );
			runAllResultsEl.appendChild( row );
		} );

		runAllResultsEl.style.display = 'block';
	}

	if ( runAllBtn ) {
		runAllBtn.addEventListener( 'click', async function () {
			const provider = select.value;
			const model = modelSelect.value;
			const spinner = document.getElementById( 'promptbench-spinner' );

			resetOutputPanels();

			btn.disabled = true;
			runAllBtn.disabled = true;
			spinner.style.display = 'inline-block';
			spinner.classList.add( 'is-active' );

			const entries = Object.entries( testCases ).filter(
				function ( entry ) {
					return entry[ 1 ].user && entry[ 1 ].user.trim() !== '';
				}
			);

			const results = [];

			try {
				for ( let i = 0; i < entries.length; i++ ) {
					const [ id, testCase ] = entries[ i ];
					if ( runAllProgressEl ) {
						runAllProgressEl.textContent =
							'Running ' +
							( i + 1 ) +
							' of ' +
							entries.length +
							' — ' +
							testCase.label;
					}
					results.push(
						await runSingleTest( id, testCase, provider, model )
					);
				}
				renderRunAllResults( results );
			} finally {
				btn.disabled = false;
				runAllBtn.disabled = false;
				spinner.style.display = '';
				spinner.classList.remove( 'is-active' );
				if ( runAllProgressEl ) {
					runAllProgressEl.textContent = '';
				}
			}
		} );
	}
} )();
