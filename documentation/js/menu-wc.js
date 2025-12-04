'use strict';

customElements.define('compodoc-menu', class extends HTMLElement {
    constructor() {
        super();
        this.isNormalMode = this.getAttribute('mode') === 'normal';
    }

    connectedCallback() {
        this.render(this.isNormalMode);
    }

    render(isNormalMode) {
        let tp = lithtml.html(`
        <nav>
            <ul class="list">
                <li class="title">
                    <a href="index.html" data-type="index-link">project-kabaxp documentation</a>
                </li>

                <li class="divider"></li>
                ${ isNormalMode ? `<div id="book-search-input" role="search"><input type="text" placeholder="Type to search"></div>` : '' }
                <li class="chapter">
                    <a data-type="chapter-link" href="index.html"><span class="icon ion-ios-home"></span>Getting started</a>
                    <ul class="links">
                                <li class="link">
                                    <a href="overview.html" data-type="chapter-link">
                                        <span class="icon ion-ios-keypad"></span>Overview
                                    </a>
                                </li>

                            <li class="link">
                                <a href="index.html" data-type="chapter-link">
                                    <span class="icon ion-ios-paper"></span>
                                        README
                                </a>
                            </li>
                                <li class="link">
                                    <a href="dependencies.html" data-type="chapter-link">
                                        <span class="icon ion-ios-list"></span>Dependencies
                                    </a>
                                </li>
                                <li class="link">
                                    <a href="properties.html" data-type="chapter-link">
                                        <span class="icon ion-ios-apps"></span>Properties
                                    </a>
                                </li>

                    </ul>
                </li>
                    <li class="chapter modules">
                        <a data-type="chapter-link" href="modules.html">
                            <div class="menu-toggler linked" data-bs-toggle="collapse" ${ isNormalMode ?
                                'data-bs-target="#modules-links"' : 'data-bs-target="#xs-modules-links"' }>
                                <span class="icon ion-ios-archive"></span>
                                <span class="link-name">Modules</span>
                                <span class="icon ion-ios-arrow-down"></span>
                            </div>
                        </a>
                        <ul class="links collapse " ${ isNormalMode ? 'id="modules-links"' : 'id="xs-modules-links"' }>
                            <li class="link">
                                <a href="modules/AiCvModule.html" data-type="entity-link" >AiCvModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-AiCvModule-85b3bc43c999fed448cd30b0c2e7cbfd56a4ab1894ba74b0aa9c514c0dd97070a3c9b1873f6109c4614364add13e522d7ac79f11ed2891a07ab3cdb942777a77"' : 'data-bs-target="#xs-controllers-links-module-AiCvModule-85b3bc43c999fed448cd30b0c2e7cbfd56a4ab1894ba74b0aa9c514c0dd97070a3c9b1873f6109c4614364add13e522d7ac79f11ed2891a07ab3cdb942777a77"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-AiCvModule-85b3bc43c999fed448cd30b0c2e7cbfd56a4ab1894ba74b0aa9c514c0dd97070a3c9b1873f6109c4614364add13e522d7ac79f11ed2891a07ab3cdb942777a77"' :
                                            'id="xs-controllers-links-module-AiCvModule-85b3bc43c999fed448cd30b0c2e7cbfd56a4ab1894ba74b0aa9c514c0dd97070a3c9b1873f6109c4614364add13e522d7ac79f11ed2891a07ab3cdb942777a77"' }>
                                            <li class="link">
                                                <a href="controllers/AiCvController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AiCvController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-AiCvModule-85b3bc43c999fed448cd30b0c2e7cbfd56a4ab1894ba74b0aa9c514c0dd97070a3c9b1873f6109c4614364add13e522d7ac79f11ed2891a07ab3cdb942777a77"' : 'data-bs-target="#xs-injectables-links-module-AiCvModule-85b3bc43c999fed448cd30b0c2e7cbfd56a4ab1894ba74b0aa9c514c0dd97070a3c9b1873f6109c4614364add13e522d7ac79f11ed2891a07ab3cdb942777a77"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-AiCvModule-85b3bc43c999fed448cd30b0c2e7cbfd56a4ab1894ba74b0aa9c514c0dd97070a3c9b1873f6109c4614364add13e522d7ac79f11ed2891a07ab3cdb942777a77"' :
                                        'id="xs-injectables-links-module-AiCvModule-85b3bc43c999fed448cd30b0c2e7cbfd56a4ab1894ba74b0aa9c514c0dd97070a3c9b1873f6109c4614364add13e522d7ac79f11ed2891a07ab3cdb942777a77"' }>
                                        <li class="link">
                                            <a href="injectables/AiCvService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AiCvService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/OpenRouterClient.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >OpenRouterClient</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/AppCacheModule.html" data-type="entity-link" >AppCacheModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/ApplicationsModule.html" data-type="entity-link" >ApplicationsModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-ApplicationsModule-a773b077e4e18d948fd13f21ecb8ed52ca458f815276f507134d415670ce946d39975e09352418626dd9b4aacfc609f70b92f47f1dc446774667b0983bd8b724"' : 'data-bs-target="#xs-controllers-links-module-ApplicationsModule-a773b077e4e18d948fd13f21ecb8ed52ca458f815276f507134d415670ce946d39975e09352418626dd9b4aacfc609f70b92f47f1dc446774667b0983bd8b724"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-ApplicationsModule-a773b077e4e18d948fd13f21ecb8ed52ca458f815276f507134d415670ce946d39975e09352418626dd9b4aacfc609f70b92f47f1dc446774667b0983bd8b724"' :
                                            'id="xs-controllers-links-module-ApplicationsModule-a773b077e4e18d948fd13f21ecb8ed52ca458f815276f507134d415670ce946d39975e09352418626dd9b4aacfc609f70b92f47f1dc446774667b0983bd8b724"' }>
                                            <li class="link">
                                                <a href="controllers/ApplicationsController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >ApplicationsController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-ApplicationsModule-a773b077e4e18d948fd13f21ecb8ed52ca458f815276f507134d415670ce946d39975e09352418626dd9b4aacfc609f70b92f47f1dc446774667b0983bd8b724"' : 'data-bs-target="#xs-injectables-links-module-ApplicationsModule-a773b077e4e18d948fd13f21ecb8ed52ca458f815276f507134d415670ce946d39975e09352418626dd9b4aacfc609f70b92f47f1dc446774667b0983bd8b724"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-ApplicationsModule-a773b077e4e18d948fd13f21ecb8ed52ca458f815276f507134d415670ce946d39975e09352418626dd9b4aacfc609f70b92f47f1dc446774667b0983bd8b724"' :
                                        'id="xs-injectables-links-module-ApplicationsModule-a773b077e4e18d948fd13f21ecb8ed52ca458f815276f507134d415670ce946d39975e09352418626dd9b4aacfc609f70b92f47f1dc446774667b0983bd8b724"' }>
                                        <li class="link">
                                            <a href="injectables/ApplicationsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >ApplicationsService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/CalendarService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >CalendarService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/FilesService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >FilesService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/GoogleCalendarProvider.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >GoogleCalendarProvider</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/InterviewKitService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >InterviewKitService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/InterviewQueue.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >InterviewQueue</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/InterviewService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >InterviewService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/MicrosoftCalendarProvider.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >MicrosoftCalendarProvider</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/NotificationService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >NotificationService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/AppModule.html" data-type="entity-link" >AppModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-AppModule-d346e74672a33274016ab6efc0b4a60b8a9b000b55b813e9dc255b9e50d8c37a3ac41d7237576967113a69d972e7f5afb5bab61488ebbb9402717fc84a8c1881"' : 'data-bs-target="#xs-controllers-links-module-AppModule-d346e74672a33274016ab6efc0b4a60b8a9b000b55b813e9dc255b9e50d8c37a3ac41d7237576967113a69d972e7f5afb5bab61488ebbb9402717fc84a8c1881"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-AppModule-d346e74672a33274016ab6efc0b4a60b8a9b000b55b813e9dc255b9e50d8c37a3ac41d7237576967113a69d972e7f5afb5bab61488ebbb9402717fc84a8c1881"' :
                                            'id="xs-controllers-links-module-AppModule-d346e74672a33274016ab6efc0b4a60b8a9b000b55b813e9dc255b9e50d8c37a3ac41d7237576967113a69d972e7f5afb5bab61488ebbb9402717fc84a8c1881"' }>
                                            <li class="link">
                                                <a href="controllers/AppController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AppController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-AppModule-d346e74672a33274016ab6efc0b4a60b8a9b000b55b813e9dc255b9e50d8c37a3ac41d7237576967113a69d972e7f5afb5bab61488ebbb9402717fc84a8c1881"' : 'data-bs-target="#xs-injectables-links-module-AppModule-d346e74672a33274016ab6efc0b4a60b8a9b000b55b813e9dc255b9e50d8c37a3ac41d7237576967113a69d972e7f5afb5bab61488ebbb9402717fc84a8c1881"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-AppModule-d346e74672a33274016ab6efc0b4a60b8a9b000b55b813e9dc255b9e50d8c37a3ac41d7237576967113a69d972e7f5afb5bab61488ebbb9402717fc84a8c1881"' :
                                        'id="xs-injectables-links-module-AppModule-d346e74672a33274016ab6efc0b4a60b8a9b000b55b813e9dc255b9e50d8c37a3ac41d7237576967113a69d972e7f5afb5bab61488ebbb9402717fc84a8c1881"' }>
                                        <li class="link">
                                            <a href="injectables/AppService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AppService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/AuthModule.html" data-type="entity-link" >AuthModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-AuthModule-21cbdb8f97a5bab05f12a6d29d03a88896a9e1eb82bab277ec010a1899519f22ba38fa8b9568320204ead816faf9f880f0c030d1b6fddd8e5b31baada652e1f7"' : 'data-bs-target="#xs-controllers-links-module-AuthModule-21cbdb8f97a5bab05f12a6d29d03a88896a9e1eb82bab277ec010a1899519f22ba38fa8b9568320204ead816faf9f880f0c030d1b6fddd8e5b31baada652e1f7"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-AuthModule-21cbdb8f97a5bab05f12a6d29d03a88896a9e1eb82bab277ec010a1899519f22ba38fa8b9568320204ead816faf9f880f0c030d1b6fddd8e5b31baada652e1f7"' :
                                            'id="xs-controllers-links-module-AuthModule-21cbdb8f97a5bab05f12a6d29d03a88896a9e1eb82bab277ec010a1899519f22ba38fa8b9568320204ead816faf9f880f0c030d1b6fddd8e5b31baada652e1f7"' }>
                                            <li class="link">
                                                <a href="controllers/AuthController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AuthController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-AuthModule-21cbdb8f97a5bab05f12a6d29d03a88896a9e1eb82bab277ec010a1899519f22ba38fa8b9568320204ead816faf9f880f0c030d1b6fddd8e5b31baada652e1f7"' : 'data-bs-target="#xs-injectables-links-module-AuthModule-21cbdb8f97a5bab05f12a6d29d03a88896a9e1eb82bab277ec010a1899519f22ba38fa8b9568320204ead816faf9f880f0c030d1b6fddd8e5b31baada652e1f7"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-AuthModule-21cbdb8f97a5bab05f12a6d29d03a88896a9e1eb82bab277ec010a1899519f22ba38fa8b9568320204ead816faf9f880f0c030d1b6fddd8e5b31baada652e1f7"' :
                                        'id="xs-injectables-links-module-AuthModule-21cbdb8f97a5bab05f12a6d29d03a88896a9e1eb82bab277ec010a1899519f22ba38fa8b9568320204ead816faf9f880f0c030d1b6fddd8e5b31baada652e1f7"' }>
                                        <li class="link">
                                            <a href="injectables/AuthService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AuthService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/HashService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >HashService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/OAuthService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >OAuthService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/RolesService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >RolesService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/CompanyModule.html" data-type="entity-link" >CompanyModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-CompanyModule-b1e10a8f30793dc1d2b1f28e5a7f2100fa09608aa87c4c599d09b7ba03ad7e31ce2e411ce1176f76b50a7e9518508e165065c2d8180ac9502abdf63f154c6ade"' : 'data-bs-target="#xs-controllers-links-module-CompanyModule-b1e10a8f30793dc1d2b1f28e5a7f2100fa09608aa87c4c599d09b7ba03ad7e31ce2e411ce1176f76b50a7e9518508e165065c2d8180ac9502abdf63f154c6ade"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-CompanyModule-b1e10a8f30793dc1d2b1f28e5a7f2100fa09608aa87c4c599d09b7ba03ad7e31ce2e411ce1176f76b50a7e9518508e165065c2d8180ac9502abdf63f154c6ade"' :
                                            'id="xs-controllers-links-module-CompanyModule-b1e10a8f30793dc1d2b1f28e5a7f2100fa09608aa87c4c599d09b7ba03ad7e31ce2e411ce1176f76b50a7e9518508e165065c2d8180ac9502abdf63f154c6ade"' }>
                                            <li class="link">
                                                <a href="controllers/CompanyController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >CompanyController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-CompanyModule-b1e10a8f30793dc1d2b1f28e5a7f2100fa09608aa87c4c599d09b7ba03ad7e31ce2e411ce1176f76b50a7e9518508e165065c2d8180ac9502abdf63f154c6ade"' : 'data-bs-target="#xs-injectables-links-module-CompanyModule-b1e10a8f30793dc1d2b1f28e5a7f2100fa09608aa87c4c599d09b7ba03ad7e31ce2e411ce1176f76b50a7e9518508e165065c2d8180ac9502abdf63f154c6ade"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-CompanyModule-b1e10a8f30793dc1d2b1f28e5a7f2100fa09608aa87c4c599d09b7ba03ad7e31ce2e411ce1176f76b50a7e9518508e165065c2d8180ac9502abdf63f154c6ade"' :
                                        'id="xs-injectables-links-module-CompanyModule-b1e10a8f30793dc1d2b1f28e5a7f2100fa09608aa87c4c599d09b7ba03ad7e31ce2e411ce1176f76b50a7e9518508e165065c2d8180ac9502abdf63f154c6ade"' }>
                                        <li class="link">
                                            <a href="injectables/CompanyService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >CompanyService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/OpenRouterClient.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >OpenRouterClient</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/ConfigModule.html" data-type="entity-link" >ConfigModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/FilesModule.html" data-type="entity-link" >FilesModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-FilesModule-351bb6173650bce4d1c72bd994d8d2379f6ba180b4ec362fa192ae1f47e880d49369b1e247efeada1d448811e37c2fc6088b10b9e55048aaa394fb02a5f27ecf"' : 'data-bs-target="#xs-controllers-links-module-FilesModule-351bb6173650bce4d1c72bd994d8d2379f6ba180b4ec362fa192ae1f47e880d49369b1e247efeada1d448811e37c2fc6088b10b9e55048aaa394fb02a5f27ecf"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-FilesModule-351bb6173650bce4d1c72bd994d8d2379f6ba180b4ec362fa192ae1f47e880d49369b1e247efeada1d448811e37c2fc6088b10b9e55048aaa394fb02a5f27ecf"' :
                                            'id="xs-controllers-links-module-FilesModule-351bb6173650bce4d1c72bd994d8d2379f6ba180b4ec362fa192ae1f47e880d49369b1e247efeada1d448811e37c2fc6088b10b9e55048aaa394fb02a5f27ecf"' }>
                                            <li class="link">
                                                <a href="controllers/FilesController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >FilesController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-FilesModule-351bb6173650bce4d1c72bd994d8d2379f6ba180b4ec362fa192ae1f47e880d49369b1e247efeada1d448811e37c2fc6088b10b9e55048aaa394fb02a5f27ecf"' : 'data-bs-target="#xs-injectables-links-module-FilesModule-351bb6173650bce4d1c72bd994d8d2379f6ba180b4ec362fa192ae1f47e880d49369b1e247efeada1d448811e37c2fc6088b10b9e55048aaa394fb02a5f27ecf"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-FilesModule-351bb6173650bce4d1c72bd994d8d2379f6ba180b4ec362fa192ae1f47e880d49369b1e247efeada1d448811e37c2fc6088b10b9e55048aaa394fb02a5f27ecf"' :
                                        'id="xs-injectables-links-module-FilesModule-351bb6173650bce4d1c72bd994d8d2379f6ba180b4ec362fa192ae1f47e880d49369b1e247efeada1d448811e37c2fc6088b10b9e55048aaa394fb02a5f27ecf"' }>
                                        <li class="link">
                                            <a href="injectables/FilesService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >FilesService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/HomeModule.html" data-type="entity-link" >HomeModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-HomeModule-a26c1fc517b0c733af5f48577853564b22468b34b03054c1c0c2129aecfb4d1cdf97ef27c4a69e5b9288f983fd87b0b41536cb26cd57dc4e52e0ca5b4b146f72"' : 'data-bs-target="#xs-controllers-links-module-HomeModule-a26c1fc517b0c733af5f48577853564b22468b34b03054c1c0c2129aecfb4d1cdf97ef27c4a69e5b9288f983fd87b0b41536cb26cd57dc4e52e0ca5b4b146f72"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-HomeModule-a26c1fc517b0c733af5f48577853564b22468b34b03054c1c0c2129aecfb4d1cdf97ef27c4a69e5b9288f983fd87b0b41536cb26cd57dc4e52e0ca5b4b146f72"' :
                                            'id="xs-controllers-links-module-HomeModule-a26c1fc517b0c733af5f48577853564b22468b34b03054c1c0c2129aecfb4d1cdf97ef27c4a69e5b9288f983fd87b0b41536cb26cd57dc4e52e0ca5b4b146f72"' }>
                                            <li class="link">
                                                <a href="controllers/HomeController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >HomeController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-HomeModule-a26c1fc517b0c733af5f48577853564b22468b34b03054c1c0c2129aecfb4d1cdf97ef27c4a69e5b9288f983fd87b0b41536cb26cd57dc4e52e0ca5b4b146f72"' : 'data-bs-target="#xs-injectables-links-module-HomeModule-a26c1fc517b0c733af5f48577853564b22468b34b03054c1c0c2129aecfb4d1cdf97ef27c4a69e5b9288f983fd87b0b41536cb26cd57dc4e52e0ca5b4b146f72"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-HomeModule-a26c1fc517b0c733af5f48577853564b22468b34b03054c1c0c2129aecfb4d1cdf97ef27c4a69e5b9288f983fd87b0b41536cb26cd57dc4e52e0ca5b4b146f72"' :
                                        'id="xs-injectables-links-module-HomeModule-a26c1fc517b0c733af5f48577853564b22468b34b03054c1c0c2129aecfb4d1cdf97ef27c4a69e5b9288f983fd87b0b41536cb26cd57dc4e52e0ca5b4b146f72"' }>
                                        <li class="link">
                                            <a href="injectables/HomeService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >HomeService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/InterviewModule.html" data-type="entity-link" >InterviewModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-InterviewModule-71225898600febf4ff17fe3c0e50d14fa92cd2438cf5aa8ac230aabe6025b64e9416743915dca820466bbd78909078a1e362055a80f5ff6b9150f2cc117d0901"' : 'data-bs-target="#xs-controllers-links-module-InterviewModule-71225898600febf4ff17fe3c0e50d14fa92cd2438cf5aa8ac230aabe6025b64e9416743915dca820466bbd78909078a1e362055a80f5ff6b9150f2cc117d0901"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-InterviewModule-71225898600febf4ff17fe3c0e50d14fa92cd2438cf5aa8ac230aabe6025b64e9416743915dca820466bbd78909078a1e362055a80f5ff6b9150f2cc117d0901"' :
                                            'id="xs-controllers-links-module-InterviewModule-71225898600febf4ff17fe3c0e50d14fa92cd2438cf5aa8ac230aabe6025b64e9416743915dca820466bbd78909078a1e362055a80f5ff6b9150f2cc117d0901"' }>
                                            <li class="link">
                                                <a href="controllers/InterviewController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >InterviewController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-InterviewModule-71225898600febf4ff17fe3c0e50d14fa92cd2438cf5aa8ac230aabe6025b64e9416743915dca820466bbd78909078a1e362055a80f5ff6b9150f2cc117d0901"' : 'data-bs-target="#xs-injectables-links-module-InterviewModule-71225898600febf4ff17fe3c0e50d14fa92cd2438cf5aa8ac230aabe6025b64e9416743915dca820466bbd78909078a1e362055a80f5ff6b9150f2cc117d0901"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-InterviewModule-71225898600febf4ff17fe3c0e50d14fa92cd2438cf5aa8ac230aabe6025b64e9416743915dca820466bbd78909078a1e362055a80f5ff6b9150f2cc117d0901"' :
                                        'id="xs-injectables-links-module-InterviewModule-71225898600febf4ff17fe3c0e50d14fa92cd2438cf5aa8ac230aabe6025b64e9416743915dca820466bbd78909078a1e362055a80f5ff6b9150f2cc117d0901"' }>
                                        <li class="link">
                                            <a href="injectables/CalendarService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >CalendarService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/GoogleCalendarProvider.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >GoogleCalendarProvider</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/InterviewKitService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >InterviewKitService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/InterviewQueue.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >InterviewQueue</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/InterviewService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >InterviewService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/MicrosoftCalendarProvider.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >MicrosoftCalendarProvider</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/NotificationService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >NotificationService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/JobsModule.html" data-type="entity-link" >JobsModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-JobsModule-85d7d9a1d2c81cf5ae957de54b0735c2c0411606199c1e90c3837ae31ceb962df86d08e626dec169e5f12d5803b63176dbcfd62eead63cb5e3ff88595bc3849b"' : 'data-bs-target="#xs-controllers-links-module-JobsModule-85d7d9a1d2c81cf5ae957de54b0735c2c0411606199c1e90c3837ae31ceb962df86d08e626dec169e5f12d5803b63176dbcfd62eead63cb5e3ff88595bc3849b"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-JobsModule-85d7d9a1d2c81cf5ae957de54b0735c2c0411606199c1e90c3837ae31ceb962df86d08e626dec169e5f12d5803b63176dbcfd62eead63cb5e3ff88595bc3849b"' :
                                            'id="xs-controllers-links-module-JobsModule-85d7d9a1d2c81cf5ae957de54b0735c2c0411606199c1e90c3837ae31ceb962df86d08e626dec169e5f12d5803b63176dbcfd62eead63cb5e3ff88595bc3849b"' }>
                                            <li class="link">
                                                <a href="controllers/JobsController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >JobsController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-JobsModule-85d7d9a1d2c81cf5ae957de54b0735c2c0411606199c1e90c3837ae31ceb962df86d08e626dec169e5f12d5803b63176dbcfd62eead63cb5e3ff88595bc3849b"' : 'data-bs-target="#xs-injectables-links-module-JobsModule-85d7d9a1d2c81cf5ae957de54b0735c2c0411606199c1e90c3837ae31ceb962df86d08e626dec169e5f12d5803b63176dbcfd62eead63cb5e3ff88595bc3849b"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-JobsModule-85d7d9a1d2c81cf5ae957de54b0735c2c0411606199c1e90c3837ae31ceb962df86d08e626dec169e5f12d5803b63176dbcfd62eead63cb5e3ff88595bc3849b"' :
                                        'id="xs-injectables-links-module-JobsModule-85d7d9a1d2c81cf5ae957de54b0735c2c0411606199c1e90c3837ae31ceb962df86d08e626dec169e5f12d5803b63176dbcfd62eead63cb5e3ff88595bc3849b"' }>
                                        <li class="link">
                                            <a href="injectables/JobsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >JobsService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SubscriptionsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SubscriptionsService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/MailModule.html" data-type="entity-link" >MailModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-MailModule-27b2f98cdc3a80c6f68cf3eacf066c3c21707c29c42e5162ba16019dd26d8d7fe738f8f6bb49ef08255c8428cc99262f31e673ac7ff156915f2dbc9bdc45e7ff"' : 'data-bs-target="#xs-injectables-links-module-MailModule-27b2f98cdc3a80c6f68cf3eacf066c3c21707c29c42e5162ba16019dd26d8d7fe738f8f6bb49ef08255c8428cc99262f31e673ac7ff156915f2dbc9bdc45e7ff"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-MailModule-27b2f98cdc3a80c6f68cf3eacf066c3c21707c29c42e5162ba16019dd26d8d7fe738f8f6bb49ef08255c8428cc99262f31e673ac7ff156915f2dbc9bdc45e7ff"' :
                                        'id="xs-injectables-links-module-MailModule-27b2f98cdc3a80c6f68cf3eacf066c3c21707c29c42e5162ba16019dd26d8d7fe738f8f6bb49ef08255c8428cc99262f31e673ac7ff156915f2dbc9bdc45e7ff"' }>
                                        <li class="link">
                                            <a href="injectables/MailService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >MailService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/PlanModule.html" data-type="entity-link" >PlanModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-PlanModule-6bdbd14940be10709eafa1f6c8805751b5a1fcf08b58cb3a0a5f9c7ed6751aa6981150e185df5eb0729117a696b40b0e0c60c241a47954ac52cd8bff168dd7bd"' : 'data-bs-target="#xs-controllers-links-module-PlanModule-6bdbd14940be10709eafa1f6c8805751b5a1fcf08b58cb3a0a5f9c7ed6751aa6981150e185df5eb0729117a696b40b0e0c60c241a47954ac52cd8bff168dd7bd"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-PlanModule-6bdbd14940be10709eafa1f6c8805751b5a1fcf08b58cb3a0a5f9c7ed6751aa6981150e185df5eb0729117a696b40b0e0c60c241a47954ac52cd8bff168dd7bd"' :
                                            'id="xs-controllers-links-module-PlanModule-6bdbd14940be10709eafa1f6c8805751b5a1fcf08b58cb3a0a5f9c7ed6751aa6981150e185df5eb0729117a696b40b0e0c60c241a47954ac52cd8bff168dd7bd"' }>
                                            <li class="link">
                                                <a href="controllers/PlansController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PlansController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-PlanModule-6bdbd14940be10709eafa1f6c8805751b5a1fcf08b58cb3a0a5f9c7ed6751aa6981150e185df5eb0729117a696b40b0e0c60c241a47954ac52cd8bff168dd7bd"' : 'data-bs-target="#xs-injectables-links-module-PlanModule-6bdbd14940be10709eafa1f6c8805751b5a1fcf08b58cb3a0a5f9c7ed6751aa6981150e185df5eb0729117a696b40b0e0c60c241a47954ac52cd8bff168dd7bd"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-PlanModule-6bdbd14940be10709eafa1f6c8805751b5a1fcf08b58cb3a0a5f9c7ed6751aa6981150e185df5eb0729117a696b40b0e0c60c241a47954ac52cd8bff168dd7bd"' :
                                        'id="xs-injectables-links-module-PlanModule-6bdbd14940be10709eafa1f6c8805751b5a1fcf08b58cb3a0a5f9c7ed6751aa6981150e185df5eb0729117a696b40b0e0c60c241a47954ac52cd8bff168dd7bd"' }>
                                        <li class="link">
                                            <a href="injectables/PlanService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PlanService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/QuestionBanksModule.html" data-type="entity-link" >QuestionBanksModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-QuestionBanksModule-d4767f691e77d28c090e7f25a55e19731332fbf94882578e5ff00d3f9bac8b07e0b98db1a1a02a72ea8e114531c01397880fd4e8128fa31a1aeba0dd518177ab"' : 'data-bs-target="#xs-controllers-links-module-QuestionBanksModule-d4767f691e77d28c090e7f25a55e19731332fbf94882578e5ff00d3f9bac8b07e0b98db1a1a02a72ea8e114531c01397880fd4e8128fa31a1aeba0dd518177ab"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-QuestionBanksModule-d4767f691e77d28c090e7f25a55e19731332fbf94882578e5ff00d3f9bac8b07e0b98db1a1a02a72ea8e114531c01397880fd4e8128fa31a1aeba0dd518177ab"' :
                                            'id="xs-controllers-links-module-QuestionBanksModule-d4767f691e77d28c090e7f25a55e19731332fbf94882578e5ff00d3f9bac8b07e0b98db1a1a02a72ea8e114531c01397880fd4e8128fa31a1aeba0dd518177ab"' }>
                                            <li class="link">
                                                <a href="controllers/QuestionBanksController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >QuestionBanksController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-QuestionBanksModule-d4767f691e77d28c090e7f25a55e19731332fbf94882578e5ff00d3f9bac8b07e0b98db1a1a02a72ea8e114531c01397880fd4e8128fa31a1aeba0dd518177ab"' : 'data-bs-target="#xs-injectables-links-module-QuestionBanksModule-d4767f691e77d28c090e7f25a55e19731332fbf94882578e5ff00d3f9bac8b07e0b98db1a1a02a72ea8e114531c01397880fd4e8128fa31a1aeba0dd518177ab"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-QuestionBanksModule-d4767f691e77d28c090e7f25a55e19731332fbf94882578e5ff00d3f9bac8b07e0b98db1a1a02a72ea8e114531c01397880fd4e8128fa31a1aeba0dd518177ab"' :
                                        'id="xs-injectables-links-module-QuestionBanksModule-d4767f691e77d28c090e7f25a55e19731332fbf94882578e5ff00d3f9bac8b07e0b98db1a1a02a72ea8e114531c01397880fd4e8128fa31a1aeba0dd518177ab"' }>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/QuestionBanksService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >QuestionBanksService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/QuestionsModule.html" data-type="entity-link" >QuestionsModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-QuestionsModule-fe20dabaa8479853613230d20ffb89eb62444879d4dc2be4d715565a24aaf0712d95a7f66ea91ea848c0ccfec8ed5f74139ea81d696683f6bacde8083094cd28"' : 'data-bs-target="#xs-controllers-links-module-QuestionsModule-fe20dabaa8479853613230d20ffb89eb62444879d4dc2be4d715565a24aaf0712d95a7f66ea91ea848c0ccfec8ed5f74139ea81d696683f6bacde8083094cd28"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-QuestionsModule-fe20dabaa8479853613230d20ffb89eb62444879d4dc2be4d715565a24aaf0712d95a7f66ea91ea848c0ccfec8ed5f74139ea81d696683f6bacde8083094cd28"' :
                                            'id="xs-controllers-links-module-QuestionsModule-fe20dabaa8479853613230d20ffb89eb62444879d4dc2be4d715565a24aaf0712d95a7f66ea91ea848c0ccfec8ed5f74139ea81d696683f6bacde8083094cd28"' }>
                                            <li class="link">
                                                <a href="controllers/QuestionsController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >QuestionsController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-QuestionsModule-fe20dabaa8479853613230d20ffb89eb62444879d4dc2be4d715565a24aaf0712d95a7f66ea91ea848c0ccfec8ed5f74139ea81d696683f6bacde8083094cd28"' : 'data-bs-target="#xs-injectables-links-module-QuestionsModule-fe20dabaa8479853613230d20ffb89eb62444879d4dc2be4d715565a24aaf0712d95a7f66ea91ea848c0ccfec8ed5f74139ea81d696683f6bacde8083094cd28"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-QuestionsModule-fe20dabaa8479853613230d20ffb89eb62444879d4dc2be4d715565a24aaf0712d95a7f66ea91ea848c0ccfec8ed5f74139ea81d696683f6bacde8083094cd28"' :
                                        'id="xs-injectables-links-module-QuestionsModule-fe20dabaa8479853613230d20ffb89eb62444879d4dc2be4d715565a24aaf0712d95a7f66ea91ea848c0ccfec8ed5f74139ea81d696683f6bacde8083094cd28"' }>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/QuestionsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >QuestionsService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/RecommendationAiModule.html" data-type="entity-link" >RecommendationAiModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-RecommendationAiModule-d2d676ad24b7648942194266822ff1107ae3f1f6ae7e395f1ac05e40ba54fee5cd198830f7f7e70213bdf06cea977fc71ec0737d972a6edfba52a2ee1b31fdc6"' : 'data-bs-target="#xs-controllers-links-module-RecommendationAiModule-d2d676ad24b7648942194266822ff1107ae3f1f6ae7e395f1ac05e40ba54fee5cd198830f7f7e70213bdf06cea977fc71ec0737d972a6edfba52a2ee1b31fdc6"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-RecommendationAiModule-d2d676ad24b7648942194266822ff1107ae3f1f6ae7e395f1ac05e40ba54fee5cd198830f7f7e70213bdf06cea977fc71ec0737d972a6edfba52a2ee1b31fdc6"' :
                                            'id="xs-controllers-links-module-RecommendationAiModule-d2d676ad24b7648942194266822ff1107ae3f1f6ae7e395f1ac05e40ba54fee5cd198830f7f7e70213bdf06cea977fc71ec0737d972a6edfba52a2ee1b31fdc6"' }>
                                            <li class="link">
                                                <a href="controllers/RecommendationAiController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >RecommendationAiController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-RecommendationAiModule-d2d676ad24b7648942194266822ff1107ae3f1f6ae7e395f1ac05e40ba54fee5cd198830f7f7e70213bdf06cea977fc71ec0737d972a6edfba52a2ee1b31fdc6"' : 'data-bs-target="#xs-injectables-links-module-RecommendationAiModule-d2d676ad24b7648942194266822ff1107ae3f1f6ae7e395f1ac05e40ba54fee5cd198830f7f7e70213bdf06cea977fc71ec0737d972a6edfba52a2ee1b31fdc6"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-RecommendationAiModule-d2d676ad24b7648942194266822ff1107ae3f1f6ae7e395f1ac05e40ba54fee5cd198830f7f7e70213bdf06cea977fc71ec0737d972a6edfba52a2ee1b31fdc6"' :
                                        'id="xs-injectables-links-module-RecommendationAiModule-d2d676ad24b7648942194266822ff1107ae3f1f6ae7e395f1ac05e40ba54fee5cd198830f7f7e70213bdf06cea977fc71ec0737d972a6edfba52a2ee1b31fdc6"' }>
                                        <li class="link">
                                            <a href="injectables/OpenRouterClient.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >OpenRouterClient</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/RecommendationAIService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >RecommendationAIService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/RolesModule.html" data-type="entity-link" >RolesModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-RolesModule-c9a0c467526b419d5c76e912a8e554274940e3ee2569ba3054b93978cd3058a2c57e23537f8cc76ab37f95f7da0c586b904535c11f9b4680d6bded351f95c748"' : 'data-bs-target="#xs-controllers-links-module-RolesModule-c9a0c467526b419d5c76e912a8e554274940e3ee2569ba3054b93978cd3058a2c57e23537f8cc76ab37f95f7da0c586b904535c11f9b4680d6bded351f95c748"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-RolesModule-c9a0c467526b419d5c76e912a8e554274940e3ee2569ba3054b93978cd3058a2c57e23537f8cc76ab37f95f7da0c586b904535c11f9b4680d6bded351f95c748"' :
                                            'id="xs-controllers-links-module-RolesModule-c9a0c467526b419d5c76e912a8e554274940e3ee2569ba3054b93978cd3058a2c57e23537f8cc76ab37f95f7da0c586b904535c11f9b4680d6bded351f95c748"' }>
                                            <li class="link">
                                                <a href="controllers/RolesController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >RolesController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-RolesModule-c9a0c467526b419d5c76e912a8e554274940e3ee2569ba3054b93978cd3058a2c57e23537f8cc76ab37f95f7da0c586b904535c11f9b4680d6bded351f95c748"' : 'data-bs-target="#xs-injectables-links-module-RolesModule-c9a0c467526b419d5c76e912a8e554274940e3ee2569ba3054b93978cd3058a2c57e23537f8cc76ab37f95f7da0c586b904535c11f9b4680d6bded351f95c748"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-RolesModule-c9a0c467526b419d5c76e912a8e554274940e3ee2569ba3054b93978cd3058a2c57e23537f8cc76ab37f95f7da0c586b904535c11f9b4680d6bded351f95c748"' :
                                        'id="xs-injectables-links-module-RolesModule-c9a0c467526b419d5c76e912a8e554274940e3ee2569ba3054b93978cd3058a2c57e23537f8cc76ab37f95f7da0c586b904535c11f9b4680d6bded351f95c748"' }>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/RolesService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >RolesService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/RubricsModule.html" data-type="entity-link" >RubricsModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-RubricsModule-1a2635616af4ea80fcc14a1cceac5965c0d2db834a7ff164e37f2bb18a6bd14c17b116d2f336450b103867156cbf78f340507a41e33156637837747ec3c2df87"' : 'data-bs-target="#xs-controllers-links-module-RubricsModule-1a2635616af4ea80fcc14a1cceac5965c0d2db834a7ff164e37f2bb18a6bd14c17b116d2f336450b103867156cbf78f340507a41e33156637837747ec3c2df87"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-RubricsModule-1a2635616af4ea80fcc14a1cceac5965c0d2db834a7ff164e37f2bb18a6bd14c17b116d2f336450b103867156cbf78f340507a41e33156637837747ec3c2df87"' :
                                            'id="xs-controllers-links-module-RubricsModule-1a2635616af4ea80fcc14a1cceac5965c0d2db834a7ff164e37f2bb18a6bd14c17b116d2f336450b103867156cbf78f340507a41e33156637837747ec3c2df87"' }>
                                            <li class="link">
                                                <a href="controllers/RubricsController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >RubricsController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-RubricsModule-1a2635616af4ea80fcc14a1cceac5965c0d2db834a7ff164e37f2bb18a6bd14c17b116d2f336450b103867156cbf78f340507a41e33156637837747ec3c2df87"' : 'data-bs-target="#xs-injectables-links-module-RubricsModule-1a2635616af4ea80fcc14a1cceac5965c0d2db834a7ff164e37f2bb18a6bd14c17b116d2f336450b103867156cbf78f340507a41e33156637837747ec3c2df87"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-RubricsModule-1a2635616af4ea80fcc14a1cceac5965c0d2db834a7ff164e37f2bb18a6bd14c17b116d2f336450b103867156cbf78f340507a41e33156637837747ec3c2df87"' :
                                        'id="xs-injectables-links-module-RubricsModule-1a2635616af4ea80fcc14a1cceac5965c0d2db834a7ff164e37f2bb18a6bd14c17b116d2f336450b103867156cbf78f340507a41e33156637837747ec3c2df87"' }>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/RubricsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >RubricsService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/SubscriptionsModule.html" data-type="entity-link" >SubscriptionsModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-SubscriptionsModule-55d635513acef0cf23a822245c9aa593b0a38cbeea98af85e8e16e7688191fa8c45694835c2323b05e360961f9a312cd39087e9d017772caa1e86846b7deae00"' : 'data-bs-target="#xs-controllers-links-module-SubscriptionsModule-55d635513acef0cf23a822245c9aa593b0a38cbeea98af85e8e16e7688191fa8c45694835c2323b05e360961f9a312cd39087e9d017772caa1e86846b7deae00"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-SubscriptionsModule-55d635513acef0cf23a822245c9aa593b0a38cbeea98af85e8e16e7688191fa8c45694835c2323b05e360961f9a312cd39087e9d017772caa1e86846b7deae00"' :
                                            'id="xs-controllers-links-module-SubscriptionsModule-55d635513acef0cf23a822245c9aa593b0a38cbeea98af85e8e16e7688191fa8c45694835c2323b05e360961f9a312cd39087e9d017772caa1e86846b7deae00"' }>
                                            <li class="link">
                                                <a href="controllers/SubscriptionsController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SubscriptionsController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-SubscriptionsModule-55d635513acef0cf23a822245c9aa593b0a38cbeea98af85e8e16e7688191fa8c45694835c2323b05e360961f9a312cd39087e9d017772caa1e86846b7deae00"' : 'data-bs-target="#xs-injectables-links-module-SubscriptionsModule-55d635513acef0cf23a822245c9aa593b0a38cbeea98af85e8e16e7688191fa8c45694835c2323b05e360961f9a312cd39087e9d017772caa1e86846b7deae00"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-SubscriptionsModule-55d635513acef0cf23a822245c9aa593b0a38cbeea98af85e8e16e7688191fa8c45694835c2323b05e360961f9a312cd39087e9d017772caa1e86846b7deae00"' :
                                        'id="xs-injectables-links-module-SubscriptionsModule-55d635513acef0cf23a822245c9aa593b0a38cbeea98af85e8e16e7688191fa8c45694835c2323b05e360961f9a312cd39087e9d017772caa1e86846b7deae00"' }>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/StripeService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >StripeService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SubscriptionsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SubscriptionsService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/SuggestModule.html" data-type="entity-link" >SuggestModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-SuggestModule-a963856bf8c5bf6775c85ca540be9f16916a28b679aa0a65e73e1eede5a69812dbb599ddf16eb56b4c930f1a8a9ca0a06c696da524f5b77628e3d4ec5f1ca818"' : 'data-bs-target="#xs-controllers-links-module-SuggestModule-a963856bf8c5bf6775c85ca540be9f16916a28b679aa0a65e73e1eede5a69812dbb599ddf16eb56b4c930f1a8a9ca0a06c696da524f5b77628e3d4ec5f1ca818"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-SuggestModule-a963856bf8c5bf6775c85ca540be9f16916a28b679aa0a65e73e1eede5a69812dbb599ddf16eb56b4c930f1a8a9ca0a06c696da524f5b77628e3d4ec5f1ca818"' :
                                            'id="xs-controllers-links-module-SuggestModule-a963856bf8c5bf6775c85ca540be9f16916a28b679aa0a65e73e1eede5a69812dbb599ddf16eb56b4c930f1a8a9ca0a06c696da524f5b77628e3d4ec5f1ca818"' }>
                                            <li class="link">
                                                <a href="controllers/SuggestController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SuggestController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-SuggestModule-a963856bf8c5bf6775c85ca540be9f16916a28b679aa0a65e73e1eede5a69812dbb599ddf16eb56b4c930f1a8a9ca0a06c696da524f5b77628e3d4ec5f1ca818"' : 'data-bs-target="#xs-injectables-links-module-SuggestModule-a963856bf8c5bf6775c85ca540be9f16916a28b679aa0a65e73e1eede5a69812dbb599ddf16eb56b4c930f1a8a9ca0a06c696da524f5b77628e3d4ec5f1ca818"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-SuggestModule-a963856bf8c5bf6775c85ca540be9f16916a28b679aa0a65e73e1eede5a69812dbb599ddf16eb56b4c930f1a8a9ca0a06c696da524f5b77628e3d4ec5f1ca818"' :
                                        'id="xs-injectables-links-module-SuggestModule-a963856bf8c5bf6775c85ca540be9f16916a28b679aa0a65e73e1eede5a69812dbb599ddf16eb56b4c930f1a8a9ca0a06c696da524f5b77628e3d4ec5f1ca818"' }>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SuggestService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SuggestService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/UsersModule.html" data-type="entity-link" >UsersModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#controllers-links-module-UsersModule-bf4df343cd3d5d7cc698481dca7ffe1ebd0c1b1f8c2e6e42f17a168d6d47995b487d6cd993007270e07404cc77c3be0e95fd078f5155e62bf688d5bb5956b0bb"' : 'data-bs-target="#xs-controllers-links-module-UsersModule-bf4df343cd3d5d7cc698481dca7ffe1ebd0c1b1f8c2e6e42f17a168d6d47995b487d6cd993007270e07404cc77c3be0e95fd078f5155e62bf688d5bb5956b0bb"' }>
                                            <span class="icon ion-md-swap"></span>
                                            <span>Controllers</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="controllers-links-module-UsersModule-bf4df343cd3d5d7cc698481dca7ffe1ebd0c1b1f8c2e6e42f17a168d6d47995b487d6cd993007270e07404cc77c3be0e95fd078f5155e62bf688d5bb5956b0bb"' :
                                            'id="xs-controllers-links-module-UsersModule-bf4df343cd3d5d7cc698481dca7ffe1ebd0c1b1f8c2e6e42f17a168d6d47995b487d6cd993007270e07404cc77c3be0e95fd078f5155e62bf688d5bb5956b0bb"' }>
                                            <li class="link">
                                                <a href="controllers/UsersController.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >UsersController</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-UsersModule-bf4df343cd3d5d7cc698481dca7ffe1ebd0c1b1f8c2e6e42f17a168d6d47995b487d6cd993007270e07404cc77c3be0e95fd078f5155e62bf688d5bb5956b0bb"' : 'data-bs-target="#xs-injectables-links-module-UsersModule-bf4df343cd3d5d7cc698481dca7ffe1ebd0c1b1f8c2e6e42f17a168d6d47995b487d6cd993007270e07404cc77c3be0e95fd078f5155e62bf688d5bb5956b0bb"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-UsersModule-bf4df343cd3d5d7cc698481dca7ffe1ebd0c1b1f8c2e6e42f17a168d6d47995b487d6cd993007270e07404cc77c3be0e95fd078f5155e62bf688d5bb5956b0bb"' :
                                        'id="xs-injectables-links-module-UsersModule-bf4df343cd3d5d7cc698481dca7ffe1ebd0c1b1f8c2e6e42f17a168d6d47995b487d6cd993007270e07404cc77c3be0e95fd078f5155e62bf688d5bb5956b0bb"' }>
                                        <li class="link">
                                            <a href="injectables/OpenRouterClient.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >OpenRouterClient</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PrismaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PrismaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TokenService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TokenService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/UsersService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >UsersService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                </ul>
                </li>
                        <li class="chapter">
                            <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#controllers-links"' :
                                'data-bs-target="#xs-controllers-links"' }>
                                <span class="icon ion-md-swap"></span>
                                <span>Controllers</span>
                                <span class="icon ion-ios-arrow-down"></span>
                            </div>
                            <ul class="links collapse " ${ isNormalMode ? 'id="controllers-links"' : 'id="xs-controllers-links"' }>
                                <li class="link">
                                    <a href="controllers/AiCvController.html" data-type="entity-link" >AiCvController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/AppController.html" data-type="entity-link" >AppController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/ApplicationsController.html" data-type="entity-link" >ApplicationsController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/AuthController.html" data-type="entity-link" >AuthController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/CacheController.html" data-type="entity-link" >CacheController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/CompanyController.html" data-type="entity-link" >CompanyController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/FilesController.html" data-type="entity-link" >FilesController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/HomeController.html" data-type="entity-link" >HomeController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/InterviewController.html" data-type="entity-link" >InterviewController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/JobsController.html" data-type="entity-link" >JobsController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/PlansController.html" data-type="entity-link" >PlansController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/QuestionBanksController.html" data-type="entity-link" >QuestionBanksController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/QuestionsController.html" data-type="entity-link" >QuestionsController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/RecommendationAiController.html" data-type="entity-link" >RecommendationAiController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/RolesController.html" data-type="entity-link" >RolesController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/RubricsController.html" data-type="entity-link" >RubricsController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/SubscriptionsController.html" data-type="entity-link" >SubscriptionsController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/SuggestController.html" data-type="entity-link" >SuggestController</a>
                                </li>
                                <li class="link">
                                    <a href="controllers/UsersController.html" data-type="entity-link" >UsersController</a>
                                </li>
                            </ul>
                        </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#classes-links"' :
                            'data-bs-target="#xs-classes-links"' }>
                            <span class="icon ion-ios-paper"></span>
                            <span>Classes</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="classes-links"' : 'id="xs-classes-links"' }>
                            <li class="link">
                                <a href="classes/Cache.html" data-type="entity-link" >Cache</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateAiCvDto.html" data-type="entity-link" >CreateAiCvDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateApplicationDto.html" data-type="entity-link" >CreateApplicationDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateAuthDto.html" data-type="entity-link" >CreateAuthDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateCacheDto.html" data-type="entity-link" >CreateCacheDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateCompanyDto.html" data-type="entity-link" >CreateCompanyDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateFileDto.html" data-type="entity-link" >CreateFileDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateHomeDto.html" data-type="entity-link" >CreateHomeDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateInterviewDto.html" data-type="entity-link" >CreateInterviewDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateJobDto.html" data-type="entity-link" >CreateJobDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreatePlanDto.html" data-type="entity-link" >CreatePlanDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateQuestionBankDto.html" data-type="entity-link" >CreateQuestionBankDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateQuestionDto.html" data-type="entity-link" >CreateQuestionDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateRecommendationAiDto.html" data-type="entity-link" >CreateRecommendationAiDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateRoleDto.html" data-type="entity-link" >CreateRoleDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateRubricDto.html" data-type="entity-link" >CreateRubricDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateSubscriptionDto.html" data-type="entity-link" >CreateSubscriptionDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateSuggestDto.html" data-type="entity-link" >CreateSuggestDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/CreateUserDto.html" data-type="entity-link" >CreateUserDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/File.html" data-type="entity-link" >File</a>
                            </li>
                            <li class="link">
                                <a href="classes/JobFilterDto.html" data-type="entity-link" >JobFilterDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/Question.html" data-type="entity-link" >Question</a>
                            </li>
                            <li class="link">
                                <a href="classes/QuestionBank.html" data-type="entity-link" >QuestionBank</a>
                            </li>
                            <li class="link">
                                <a href="classes/Rubric.html" data-type="entity-link" >Rubric</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateAiCvDto.html" data-type="entity-link" >UpdateAiCvDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateApplicationDto.html" data-type="entity-link" >UpdateApplicationDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateAuthDto.html" data-type="entity-link" >UpdateAuthDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateCacheDto.html" data-type="entity-link" >UpdateCacheDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateCompanyDto.html" data-type="entity-link" >UpdateCompanyDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateFileDto.html" data-type="entity-link" >UpdateFileDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateHomeDto.html" data-type="entity-link" >UpdateHomeDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateInterviewDto.html" data-type="entity-link" >UpdateInterviewDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateJobDto.html" data-type="entity-link" >UpdateJobDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdatePlanDto.html" data-type="entity-link" >UpdatePlanDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateQuestionBankDto.html" data-type="entity-link" >UpdateQuestionBankDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateQuestionDto.html" data-type="entity-link" >UpdateQuestionDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateRecommendationAiDto.html" data-type="entity-link" >UpdateRecommendationAiDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateRoleDto.html" data-type="entity-link" >UpdateRoleDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateRubricDto.html" data-type="entity-link" >UpdateRubricDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateSubscriptionDto.html" data-type="entity-link" >UpdateSubscriptionDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateSuggestDto.html" data-type="entity-link" >UpdateSuggestDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateUserDto.html" data-type="entity-link" >UpdateUserDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/ZodScopedPipe.html" data-type="entity-link" >ZodScopedPipe</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#injectables-links"' :
                                'data-bs-target="#xs-injectables-links"' }>
                                <span class="icon ion-md-arrow-round-down"></span>
                                <span>Injectables</span>
                                <span class="icon ion-ios-arrow-down"></span>
                            </div>
                            <ul class="links collapse " ${ isNormalMode ? 'id="injectables-links"' : 'id="xs-injectables-links"' }>
                                <li class="link">
                                    <a href="injectables/AiCvService.html" data-type="entity-link" >AiCvService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ApplicationsService.html" data-type="entity-link" >ApplicationsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AppService.html" data-type="entity-link" >AppService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AuthService.html" data-type="entity-link" >AuthService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/CacheService.html" data-type="entity-link" >CacheService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/CalendarService.html" data-type="entity-link" >CalendarService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/CompanyService.html" data-type="entity-link" >CompanyService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/FilesService.html" data-type="entity-link" >FilesService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/GoogleCalendarProvider.html" data-type="entity-link" >GoogleCalendarProvider</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/HashService.html" data-type="entity-link" >HashService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/HomeService.html" data-type="entity-link" >HomeService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/InterviewKitService.html" data-type="entity-link" >InterviewKitService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/InterviewQueue.html" data-type="entity-link" >InterviewQueue</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/InterviewService.html" data-type="entity-link" >InterviewService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/JobsService.html" data-type="entity-link" >JobsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MailService.html" data-type="entity-link" >MailService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MicrosoftCalendarProvider.html" data-type="entity-link" >MicrosoftCalendarProvider</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/NotificationService.html" data-type="entity-link" >NotificationService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/OAuthService.html" data-type="entity-link" >OAuthService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/OpenRouterClient.html" data-type="entity-link" >OpenRouterClient</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PlanService.html" data-type="entity-link" >PlanService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PrismaService.html" data-type="entity-link" >PrismaService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/QuestionBanksService.html" data-type="entity-link" >QuestionBanksService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/QuestionsService.html" data-type="entity-link" >QuestionsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RecommendationAIService.html" data-type="entity-link" >RecommendationAIService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RolesService.html" data-type="entity-link" >RolesService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RubricsService.html" data-type="entity-link" >RubricsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/StripeService.html" data-type="entity-link" >StripeService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SubscriptionsService.html" data-type="entity-link" >SubscriptionsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SuggestService.html" data-type="entity-link" >SuggestService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/TokenService.html" data-type="entity-link" >TokenService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UsersService.html" data-type="entity-link" >UsersService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ZodValidationPipe.html" data-type="entity-link" >ZodValidationPipe</a>
                                </li>
                            </ul>
                        </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#guards-links"' :
                            'data-bs-target="#xs-guards-links"' }>
                            <span class="icon ion-ios-lock"></span>
                            <span>Guards</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="guards-links"' : 'id="xs-guards-links"' }>
                            <li class="link">
                                <a href="guards/JwtAccessGuard.html" data-type="entity-link" >JwtAccessGuard</a>
                            </li>
                            <li class="link">
                                <a href="guards/PolicyGuard.html" data-type="entity-link" >PolicyGuard</a>
                            </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#interfaces-links"' :
                            'data-bs-target="#xs-interfaces-links"' }>
                            <span class="icon ion-md-information-circle-outline"></span>
                            <span>Interfaces</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? ' id="interfaces-links"' : 'id="xs-interfaces-links"' }>
                            <li class="link">
                                <a href="interfaces/AccessPolicyDelegate.html" data-type="entity-link" >AccessPolicyDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AccessPolicyFieldRefs.html" data-type="entity-link" >AccessPolicyFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AICountDelegate.html" data-type="entity-link" >AICountDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AICountFieldRefs.html" data-type="entity-link" >AICountFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApplicationTestDelegate.html" data-type="entity-link" >ApplicationTestDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApplicationTestFieldRefs.html" data-type="entity-link" >ApplicationTestFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApprovalStageDelegate.html" data-type="entity-link" >ApprovalStageDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApprovalStageFieldRefs.html" data-type="entity-link" >ApprovalStageFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AssessmentTestDelegate.html" data-type="entity-link" >AssessmentTestDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AssessmentTestFieldRefs.html" data-type="entity-link" >AssessmentTestFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AuditLogDelegate.html" data-type="entity-link" >AuditLogDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AuditLogFieldRefs.html" data-type="entity-link" >AuditLogFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AuthenticatedRequest.html" data-type="entity-link" >AuthenticatedRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AuthUserPayload.html" data-type="entity-link" >AuthUserPayload</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BackgroundCheckDelegate.html" data-type="entity-link" >BackgroundCheckDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BackgroundCheckFieldRefs.html" data-type="entity-link" >BackgroundCheckFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BenefitDelegate.html" data-type="entity-link" >BenefitDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BenefitFieldRefs.html" data-type="entity-link" >BenefitFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BenefitGroupDelegate.html" data-type="entity-link" >BenefitGroupDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BenefitGroupFieldRefs.html" data-type="entity-link" >BenefitGroupFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidateCV.html" data-type="entity-link" >CandidateCV</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidatePortalTokenDelegate.html" data-type="entity-link" >CandidatePortalTokenDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidatePortalTokenFieldRefs.html" data-type="entity-link" >CandidatePortalTokenFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidateSourceDelegate.html" data-type="entity-link" >CandidateSourceDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidateSourceFieldRefs.html" data-type="entity-link" >CandidateSourceFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidateStageDelegate.html" data-type="entity-link" >CandidateStageDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidateStageFieldRefs.html" data-type="entity-link" >CandidateStageFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidateTestResultDelegate.html" data-type="entity-link" >CandidateTestResultDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CandidateTestResultFieldRefs.html" data-type="entity-link" >CandidateTestResultFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanyDelegate.html" data-type="entity-link" >CompanyDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanyFieldRefs.html" data-type="entity-link" >CompanyFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanyPartnerDelegate.html" data-type="entity-link" >CompanyPartnerDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanyPartnerFieldRefs.html" data-type="entity-link" >CompanyPartnerFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanyRatingAggDelegate.html" data-type="entity-link" >CompanyRatingAggDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanyRatingAggFieldRefs.html" data-type="entity-link" >CompanyRatingAggFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanyReviewDelegate.html" data-type="entity-link" >CompanyReviewDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanyReviewFieldRefs.html" data-type="entity-link" >CompanyReviewFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanySubscriptionDelegate.html" data-type="entity-link" >CompanySubscriptionDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CompanySubscriptionFieldRefs.html" data-type="entity-link" >CompanySubscriptionFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CVTemplateDelegate.html" data-type="entity-link" >CVTemplateDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CVTemplateFieldRefs.html" data-type="entity-link" >CVTemplateFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EEODataDelegate.html" data-type="entity-link" >EEODataDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EEODataFieldRefs.html" data-type="entity-link" >EEODataFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmailVerificationTokenDelegate.html" data-type="entity-link" >EmailVerificationTokenDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmailVerificationTokenFieldRefs.html" data-type="entity-link" >EmailVerificationTokenFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmployeeCompanyDelegate.html" data-type="entity-link" >EmployeeCompanyDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmployeeCompanyFieldRefs.html" data-type="entity-link" >EmployeeCompanyFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmployeeReferralDelegate.html" data-type="entity-link" >EmployeeReferralDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmployeeReferralFieldRefs.html" data-type="entity-link" >EmployeeReferralFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GeneratedCVDelegate.html" data-type="entity-link" >GeneratedCVDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GeneratedCVFieldRefs.html" data-type="entity-link" >GeneratedCVFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GeneratedRecommendationDelegate.html" data-type="entity-link" >GeneratedRecommendationDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GeneratedRecommendationFieldRefs.html" data-type="entity-link" >GeneratedRecommendationFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GoogleCreateArgs.html" data-type="entity-link" >GoogleCreateArgs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GoogleCreateResult.html" data-type="entity-link" >GoogleCreateResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewDelegate.html" data-type="entity-link" >InterviewDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewerAssignmentDelegate.html" data-type="entity-link" >InterviewerAssignmentDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewerAssignmentFieldRefs.html" data-type="entity-link" >InterviewerAssignmentFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewFeedbackDelegate.html" data-type="entity-link" >InterviewFeedbackDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewFeedbackFieldRefs.html" data-type="entity-link" >InterviewFeedbackFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewFieldRefs.html" data-type="entity-link" >InterviewFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewNoteDelegate.html" data-type="entity-link" >InterviewNoteDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewNoteFieldRefs.html" data-type="entity-link" >InterviewNoteFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewQuestionUsageDelegate.html" data-type="entity-link" >InterviewQuestionUsageDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewQuestionUsageFieldRefs.html" data-type="entity-link" >InterviewQuestionUsageFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewRecordingDelegate.html" data-type="entity-link" >InterviewRecordingDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewRecordingFieldRefs.html" data-type="entity-link" >InterviewRecordingFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewReminderDelegate.html" data-type="entity-link" >InterviewReminderDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewReminderFieldRefs.html" data-type="entity-link" >InterviewReminderFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewTemplateDelegate.html" data-type="entity-link" >InterviewTemplateDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InterviewTemplateFieldRefs.html" data-type="entity-link" >InterviewTemplateFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JDReviewDelegate.html" data-type="entity-link" >JDReviewDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JDReviewFieldRefs.html" data-type="entity-link" >JDReviewFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobBenefitDelegate.html" data-type="entity-link" >JobBenefitDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobBenefitFieldRefs.html" data-type="entity-link" >JobBenefitFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobDelegate.html" data-type="entity-link" >JobDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobDescriptionDelegate.html" data-type="entity-link" >JobDescriptionDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobDescriptionFieldRefs.html" data-type="entity-link" >JobDescriptionFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobFieldRefs.html" data-type="entity-link" >JobFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobOfferDelegate.html" data-type="entity-link" >JobOfferDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobOfferFieldRefs.html" data-type="entity-link" >JobOfferFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobPostDelegate.html" data-type="entity-link" >JobPostDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobPostFieldRefs.html" data-type="entity-link" >JobPostFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobPostSaveDelegate.html" data-type="entity-link" >JobPostSaveDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobPostSaveFieldRefs.html" data-type="entity-link" >JobPostSaveFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobPostViewDelegate.html" data-type="entity-link" >JobPostViewDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobPostViewFieldRefs.html" data-type="entity-link" >JobPostViewFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobRecommendationDelegate.html" data-type="entity-link" >JobRecommendationDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JobRecommendationFieldRefs.html" data-type="entity-link" >JobRecommendationFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/JwtAccessPayload.html" data-type="entity-link" >JwtAccessPayload</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LearningResourceDelegate.html" data-type="entity-link" >LearningResourceDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LearningResourceFieldRefs.html" data-type="entity-link" >LearningResourceFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LoginAttemptDelegate.html" data-type="entity-link" >LoginAttemptDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LoginAttemptFieldRefs.html" data-type="entity-link" >LoginAttemptFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LoginInput.html" data-type="entity-link" >LoginInput</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MsCreateArgs.html" data-type="entity-link" >MsCreateArgs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MsCreateResult.html" data-type="entity-link" >MsCreateResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/OAuthAccountDelegate.html" data-type="entity-link" >OAuthAccountDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/OAuthAccountFieldRefs.html" data-type="entity-link" >OAuthAccountFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PartnerDelegate.html" data-type="entity-link" >PartnerDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PartnerFieldRefs.html" data-type="entity-link" >PartnerFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PasswordResetTokenDelegate.html" data-type="entity-link" >PasswordResetTokenDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PasswordResetTokenFieldRefs.html" data-type="entity-link" >PasswordResetTokenFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PaymentDelegate.html" data-type="entity-link" >PaymentDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PaymentFieldRefs.html" data-type="entity-link" >PaymentFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PermissionDelegate.html" data-type="entity-link" >PermissionDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PermissionFieldRefs.html" data-type="entity-link" >PermissionFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PlanDelegate.html" data-type="entity-link" >PlanDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PlanFieldRefs.html" data-type="entity-link" >PlanFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__AccessPolicyClient.html" data-type="entity-link" >Prisma__AccessPolicyClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__AICountClient.html" data-type="entity-link" >Prisma__AICountClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__ApplicationTestClient.html" data-type="entity-link" >Prisma__ApplicationTestClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__ApprovalStageClient.html" data-type="entity-link" >Prisma__ApprovalStageClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__AssessmentTestClient.html" data-type="entity-link" >Prisma__AssessmentTestClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__AuditLogClient.html" data-type="entity-link" >Prisma__AuditLogClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__BackgroundCheckClient.html" data-type="entity-link" >Prisma__BackgroundCheckClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__BenefitClient.html" data-type="entity-link" >Prisma__BenefitClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__BenefitGroupClient.html" data-type="entity-link" >Prisma__BenefitGroupClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CandidatePortalTokenClient.html" data-type="entity-link" >Prisma__CandidatePortalTokenClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CandidateSourceClient.html" data-type="entity-link" >Prisma__CandidateSourceClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CandidateStageClient.html" data-type="entity-link" >Prisma__CandidateStageClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CandidateTestResultClient.html" data-type="entity-link" >Prisma__CandidateTestResultClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CompanyClient.html" data-type="entity-link" >Prisma__CompanyClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CompanyPartnerClient.html" data-type="entity-link" >Prisma__CompanyPartnerClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CompanyRatingAggClient.html" data-type="entity-link" >Prisma__CompanyRatingAggClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CompanyReviewClient.html" data-type="entity-link" >Prisma__CompanyReviewClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CompanySubscriptionClient.html" data-type="entity-link" >Prisma__CompanySubscriptionClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__CVTemplateClient.html" data-type="entity-link" >Prisma__CVTemplateClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__EEODataClient.html" data-type="entity-link" >Prisma__EEODataClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__EmailVerificationTokenClient.html" data-type="entity-link" >Prisma__EmailVerificationTokenClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__EmployeeCompanyClient.html" data-type="entity-link" >Prisma__EmployeeCompanyClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__EmployeeReferralClient.html" data-type="entity-link" >Prisma__EmployeeReferralClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__GeneratedCVClient.html" data-type="entity-link" >Prisma__GeneratedCVClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__GeneratedRecommendationClient.html" data-type="entity-link" >Prisma__GeneratedRecommendationClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__InterviewClient.html" data-type="entity-link" >Prisma__InterviewClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__InterviewerAssignmentClient.html" data-type="entity-link" >Prisma__InterviewerAssignmentClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__InterviewFeedbackClient.html" data-type="entity-link" >Prisma__InterviewFeedbackClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__InterviewNoteClient.html" data-type="entity-link" >Prisma__InterviewNoteClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__InterviewQuestionUsageClient.html" data-type="entity-link" >Prisma__InterviewQuestionUsageClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__InterviewRecordingClient.html" data-type="entity-link" >Prisma__InterviewRecordingClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__InterviewReminderClient.html" data-type="entity-link" >Prisma__InterviewReminderClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__InterviewTemplateClient.html" data-type="entity-link" >Prisma__InterviewTemplateClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JDReviewClient.html" data-type="entity-link" >Prisma__JDReviewClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JobBenefitClient.html" data-type="entity-link" >Prisma__JobBenefitClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JobClient.html" data-type="entity-link" >Prisma__JobClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JobDescriptionClient.html" data-type="entity-link" >Prisma__JobDescriptionClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JobOfferClient.html" data-type="entity-link" >Prisma__JobOfferClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JobPostClient.html" data-type="entity-link" >Prisma__JobPostClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JobPostSaveClient.html" data-type="entity-link" >Prisma__JobPostSaveClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JobPostViewClient.html" data-type="entity-link" >Prisma__JobPostViewClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__JobRecommendationClient.html" data-type="entity-link" >Prisma__JobRecommendationClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__LearningResourceClient.html" data-type="entity-link" >Prisma__LearningResourceClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__LoginAttemptClient.html" data-type="entity-link" >Prisma__LoginAttemptClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__OAuthAccountClient.html" data-type="entity-link" >Prisma__OAuthAccountClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__PartnerClient.html" data-type="entity-link" >Prisma__PartnerClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__PasswordResetTokenClient.html" data-type="entity-link" >Prisma__PasswordResetTokenClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__PaymentClient.html" data-type="entity-link" >Prisma__PaymentClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__PermissionClient.html" data-type="entity-link" >Prisma__PermissionClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__PlanClient.html" data-type="entity-link" >Prisma__PlanClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__ProctorLogClient.html" data-type="entity-link" >Prisma__ProctorLogClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__QuestionBankClient.html" data-type="entity-link" >Prisma__QuestionBankClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__QuestionClient.html" data-type="entity-link" >Prisma__QuestionClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__RecommendationFeedbackClient.html" data-type="entity-link" >Prisma__RecommendationFeedbackClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__RefreshTokenClient.html" data-type="entity-link" >Prisma__RefreshTokenClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__ResumeParsingClient.html" data-type="entity-link" >Prisma__ResumeParsingClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__ResumePersonalClient.html" data-type="entity-link" >Prisma__ResumePersonalClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__RoleClient.html" data-type="entity-link" >Prisma__RoleClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__RoleHierarchyClient.html" data-type="entity-link" >Prisma__RoleHierarchyClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__RolePermissionClient.html" data-type="entity-link" >Prisma__RolePermissionClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__RubricCriterionTemplateClient.html" data-type="entity-link" >Prisma__RubricCriterionTemplateClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__RubricTemplateClient.html" data-type="entity-link" >Prisma__RubricTemplateClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__SchedulerNotificationClient.html" data-type="entity-link" >Prisma__SchedulerNotificationClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__StageTemplateClient.html" data-type="entity-link" >Prisma__StageTemplateClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__UserClient.html" data-type="entity-link" >Prisma__UserClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__UserCredentialClient.html" data-type="entity-link" >Prisma__UserCredentialClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Prisma__UserRoleClient.html" data-type="entity-link" >Prisma__UserRoleClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PrismaClient.html" data-type="entity-link" >PrismaClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PrismaClientConstructor.html" data-type="entity-link" >PrismaClientConstructor</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ProctorLogDelegate.html" data-type="entity-link" >ProctorLogDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ProctorLogFieldRefs.html" data-type="entity-link" >ProctorLogFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PublicUser.html" data-type="entity-link" >PublicUser</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PublicUser-1.html" data-type="entity-link" >PublicUser</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/QuestionBankDelegate.html" data-type="entity-link" >QuestionBankDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/QuestionBankFieldRefs.html" data-type="entity-link" >QuestionBankFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/QuestionDelegate.html" data-type="entity-link" >QuestionDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/QuestionFieldRefs.html" data-type="entity-link" >QuestionFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RecommendationFeedbackDelegate.html" data-type="entity-link" >RecommendationFeedbackDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RecommendationFeedbackFieldRefs.html" data-type="entity-link" >RecommendationFeedbackFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RefreshInput.html" data-type="entity-link" >RefreshInput</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RefreshTokenDelegate.html" data-type="entity-link" >RefreshTokenDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RefreshTokenFieldRefs.html" data-type="entity-link" >RefreshTokenFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ResumeParsingDelegate.html" data-type="entity-link" >ResumeParsingDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ResumeParsingFieldRefs.html" data-type="entity-link" >ResumeParsingFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ResumePersonalDelegate.html" data-type="entity-link" >ResumePersonalDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ResumePersonalFieldRefs.html" data-type="entity-link" >ResumePersonalFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RoleDelegate.html" data-type="entity-link" >RoleDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RoleFieldRefs.html" data-type="entity-link" >RoleFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RoleHierarchyDelegate.html" data-type="entity-link" >RoleHierarchyDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RoleHierarchyFieldRefs.html" data-type="entity-link" >RoleHierarchyFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RolePermissionDelegate.html" data-type="entity-link" >RolePermissionDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RolePermissionFieldRefs.html" data-type="entity-link" >RolePermissionFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RubricCriterionTemplateDelegate.html" data-type="entity-link" >RubricCriterionTemplateDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RubricCriterionTemplateFieldRefs.html" data-type="entity-link" >RubricCriterionTemplateFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RubricTemplateDelegate.html" data-type="entity-link" >RubricTemplateDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RubricTemplateFieldRefs.html" data-type="entity-link" >RubricTemplateFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SchedulerNotificationDelegate.html" data-type="entity-link" >SchedulerNotificationDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SchedulerNotificationFieldRefs.html" data-type="entity-link" >SchedulerNotificationFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/StageTemplateDelegate.html" data-type="entity-link" >StageTemplateDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/StageTemplateFieldRefs.html" data-type="entity-link" >StageTemplateFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TokenPair.html" data-type="entity-link" >TokenPair</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TokenPair-1.html" data-type="entity-link" >TokenPair</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TypeMapCb.html" data-type="entity-link" >TypeMapCb</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserCredentialDelegate.html" data-type="entity-link" >UserCredentialDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserCredentialFieldRefs.html" data-type="entity-link" >UserCredentialFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserDelegate.html" data-type="entity-link" >UserDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserFieldRefs.html" data-type="entity-link" >UserFieldRefs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserRoleDelegate.html" data-type="entity-link" >UserRoleDelegate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserRoleFieldRefs.html" data-type="entity-link" >UserRoleFieldRefs</a>
                            </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#miscellaneous-links"'
                            : 'data-bs-target="#xs-miscellaneous-links"' }>
                            <span class="icon ion-ios-cube"></span>
                            <span>Miscellaneous</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="miscellaneous-links"' : 'id="xs-miscellaneous-links"' }>
                            <li class="link">
                                <a href="miscellaneous/functions.html" data-type="entity-link">Functions</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/typealiases.html" data-type="entity-link">Type aliases</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/variables.html" data-type="entity-link">Variables</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <a data-type="chapter-link" href="routes.html"><span class="icon ion-ios-git-branch"></span>Routes</a>
                        </li>
                    <li class="chapter">
                        <a data-type="chapter-link" href="coverage.html"><span class="icon ion-ios-stats"></span>Documentation coverage</a>
                    </li>
                    <li class="divider"></li>
                    <li class="copyright">
                        Documentation generated using <a href="https://compodoc.app/" target="_blank" rel="noopener noreferrer">
                            <img data-src="images/compodoc-vectorise.png" class="img-responsive" data-type="compodoc-logo">
                        </a>
                    </li>
            </ul>
        </nav>
        `);
        this.innerHTML = tp.strings;
    }
});