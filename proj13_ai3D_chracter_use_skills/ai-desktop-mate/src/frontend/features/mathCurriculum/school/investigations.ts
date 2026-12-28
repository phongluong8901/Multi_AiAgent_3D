import {countingStudies} from './countingStudies';
import {gridStudies} from './gridStudies';
import {solidStudies} from './solidStudies';
import {algebraStudies} from './algebraStudies';
import {binomialStudies} from './binomialStudies';
import {curveStudies} from './curveStudies';

import {reviewActivities} from './reviewActivities';
import {imoNext} from './imoNext';
import {vmoFirst,vmoSecond} from './vmo26';
import {shortlistMore} from './shortlistMore';
import {waves} from './waveReview';
import {reviewUnits} from './reviewUnits';
import {extensionUnits} from './extensionUnits';
import {reasoningUnit} from './reasoningUnit';
import {placeValueUnits} from './placeValueUnits';
import {planeUnits} from './planeUnits';
import {experimentUnits} from './experimentUnits';
import {dataUnits} from './dataUnits';
import {numberUnits} from './numberUnits';
import {internationalFinish} from './internationalFinish';
import {nationalGeometry} from './nationalGeometry';
import {nationalAlgebra} from './nationalAlgebra';

export const coreUnits=[...placeValueUnits,...planeUnits,...experimentUnits,...dataUnits,...numberUnits,...extensionUnits,...reviewUnits,waves];
export const investigations=[
  ...countingStudies,...gridStudies,...algebraStudies,...solidStudies,...curveStudies,...binomialStudies,
  ...coreUnits.map(reasoningUnit),nationalGeometry,nationalAlgebra,internationalFinish,shortlistMore,vmoFirst,vmoSecond,imoNext,...reviewActivities
];
