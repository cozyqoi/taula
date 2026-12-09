export type ReviewKind="routes"|"peaks";
export type ReviewSummary={count:number;average:number|null};
export type PublicReview={id:string;authorName:string;authorIsGuide:boolean;rating:number;comment:string;publishedAt:string;editedAt:string|null};
export const canWriteReviews=(role:string|null)=>role==="Tourist"||role==="Guide";
export type ReviewItem=PublicReview&{status:"PUBLISHED"|"HIDDEN"|"DELETED";moderationStatus:"PUBLISHED"|"HIDDEN";reason:string|null;target:{kind:ReviewKind;id:string;available:boolean;slug?:string;nameKk?:string;nameRu?:string;nameEn?:string};moderations?:{id:string;status:string;reason:string;createdAt:string}[]};
export type ReviewPage<T=PublicReview>={items:T[];page:number;pages:number;total:number;summary?:ReviewSummary};
export class ReviewError extends Error{constructor(public code:string,public status=422){super(code);}}
export function reviewInput(body:Record<string,unknown>){
 if(typeof body.rating!=="number"||!Number.isInteger(body.rating)||body.rating<1||body.rating>5)throw new ReviewError("ratingInvalid");
 if(typeof body.comment!=="string")throw new ReviewError("commentInvalid");
 const comment=body.comment.trim(),length=[...comment].length;if(length<10||length>2000)throw new ReviewError("commentInvalid");
 return {rating:body.rating,comment};
}
