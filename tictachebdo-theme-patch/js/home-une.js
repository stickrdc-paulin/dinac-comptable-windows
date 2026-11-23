/**
 * À la une — rotation de la grande photo parmi les 8 titres.
 */
( function () {
	'use strict';

	var pack = document.querySelector( '[data-tth-une-rotate]' );
	if ( ! pack ) {
		return;
	}

	var heroes = Array.prototype.slice.call( pack.querySelectorAll( '.tth-home-pack-lead .tth-hero' ) );
	var rails  = Array.prototype.slice.call( pack.querySelectorAll( '.tth-home-pack-rail [data-une-id]' ) );
	if ( heroes.length < 2 ) {
		return;
	}

	if ( window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches ) {
		return;
	}

	var ms = parseInt( pack.getAttribute( 'data-tth-une-rotate' ), 10 );
	if ( ! ms || ms < 2000 ) {
		ms = 10000;
	}

	var index = 0;
	var timer = null;

	function show( n ) {
		var i;
		var id;
		n = ( ( n % heroes.length ) + heroes.length ) % heroes.length;
		for ( i = 0; i < heroes.length; i++ ) {
			if ( i === n ) {
				heroes[ i ].classList.add( 'is-une-active' );
			} else {
				heroes[ i ].classList.remove( 'is-une-active' );
			}
		}
		id = heroes[ n ].getAttribute( 'data-une-id' );
		for ( i = 0; i < rails.length; i++ ) {
			rails[ i ].hidden = rails[ i ].getAttribute( 'data-une-id' ) === id;
		}
		index = n;
		try {
			document.dispatchEvent( new CustomEvent( 'tth:une-change', { detail: { index: n, id: id } } ) );
		} catch ( e ) {
			/* IE ignore */
		}
	}

	function tick() {
		show( index + 1 );
	}

	function stop() {
		if ( timer ) {
			clearInterval( timer );
			timer = null;
		}
	}

	function start() {
		stop();
		timer = setInterval( tick, ms );
	}

	pack.addEventListener( 'mouseenter', stop );
	pack.addEventListener( 'mouseleave', start );
	pack.addEventListener( 'focusin', stop );
	pack.addEventListener( 'focusout', start );
	document.addEventListener( 'visibilitychange', function () {
		if ( document.hidden ) {
			stop();
		} else {
			start();
		}
	} );

	start();
}() );
